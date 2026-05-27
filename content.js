if (!window._twitchTimerInitialized) {
  window._twitchTimerInitialized = true;

  let isRunning = false;
  let currentSettings = null;
  let nextFireTime = null;
  let timerTimeout = null;

  function getRandomDelay(minMinutes, maxMinutes) {
    const minMs = minMinutes * 60 * 1000;
    const maxMs = maxMinutes * 60 * 1000;
    return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  }

  // Retourne un message aléatoire parmi la liste (filtre les vides)
  function pickRandomMessage(messages) {
    const valid = (messages || []).filter((m) => m && m.trim().length > 0);
    if (valid.length === 0) return null;
    return valid[Math.floor(Math.random() * valid.length)].trim();
  }

  async function sendTwitchMessage(text) {
    const input = document.querySelector('[data-a-target="chat-input"]');
    if (!input) {
      console.warn("[TwitchTimer] Chat input introuvable");
      return;
    }

    input.focus();
    document.execCommand("selectAll", false);
    document.execCommand("delete", false);

    // ClipboardEvent déclenche la mise à jour de l'état React
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    input.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      }),
    );

    // Attendre que React réconcilie son état
    await new Promise((r) => setTimeout(r, 150));

    const sendBtn = document.querySelector(
      '[data-a-target="chat-send-button"]',
    );
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
      return;
    }

    // Fallback : touche Entrée
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
      }),
    );
  }

  function scheduleNext() {
    if (!isRunning || !currentSettings) return;

    const delay = getRandomDelay(
      currentSettings.minMinutes,
      currentSettings.maxMinutes,
    );
    nextFireTime = Date.now() + delay;

    timerTimeout = setTimeout(async () => {
      if (!isRunning || !currentSettings) return;

      // Sélection aléatoire du message au moment du fire
      const text = pickRandomMessage(currentSettings.messages);
      if (text) {
        try {
          await sendTwitchMessage(text);
        } catch (e) {
          console.error("[TwitchTimer] Erreur envoi :", e);
        }
      }

      scheduleNext();
    }, delay);
  }

  function start(settings) {
    stop();
    isRunning = true;
    currentSettings = settings;

    // Envoi immédiat d'un message aléatoire, puis boucle
    const firstMsg = pickRandomMessage(settings.messages);
    if (firstMsg) sendTwitchMessage(firstMsg).catch(console.error);
    scheduleNext();
  }

  function stop() {
    isRunning = false;
    currentSettings = null;
    nextFireTime = null;
    if (timerTimeout) {
      clearTimeout(timerTimeout);
      timerTimeout = null;
    }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    switch (msg.action) {
      case "ping":
        sendResponse({ pong: true });
        break;
      case "start":
        start(msg.settings);
        sendResponse({ isRunning: true, nextFireTime });
        break;
      case "stop":
        stop();
        sendResponse({ isRunning: false, nextFireTime: null });
        break;
      case "status":
        sendResponse({ isRunning, nextFireTime });
        break;
    }
    return true;
  });
}
