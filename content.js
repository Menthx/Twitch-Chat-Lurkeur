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

  async function sendTwitchMessage(text) {
    const input = document.querySelector('[data-a-target="chat-input"]');
    if (!input) {
      console.warn('[TwitchTimer] Chat input introuvable');
      return;
    }

    input.focus();
    document.execCommand('selectAll', false);
    document.execCommand('delete', false);

    // ClipboardEvent déclenche la mise à jour de l'état React
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    input.dispatchEvent(new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
      clipboardData: dt,
    }));

    // Attendre que React reconcilie son état
    await new Promise(r => setTimeout(r, 150));

    const sendBtn = document.querySelector('[data-a-target="chat-send-button"]');
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
      return;
    }

    // Fallback : touche Entrée
    input.dispatchEvent(new KeyboardEvent('keydown', {
      bubbles: true, cancelable: true,
      key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
    }));
  }

  function scheduleNext() {
    if (!isRunning || !currentSettings) return;

    const delay = getRandomDelay(currentSettings.minMinutes, currentSettings.maxMinutes);
    nextFireTime = Date.now() + delay;

    timerTimeout = setTimeout(async () => {
      // Vérifier que le timer est toujours actif au moment de l'envoi
      if (!isRunning || !currentSettings) return;

      try {
        await sendTwitchMessage(currentSettings.message);
      } catch (e) {
        console.error('[TwitchTimer] Erreur envoi :', e);
      }

      // Reprogrammer le prochain envoi (boucle)
      scheduleNext();
    }, delay);
  }

  function start(settings) {
    stop();
    isRunning = true;
    currentSettings = settings;

    // Envoi immédiat, puis boucle
    sendTwitchMessage(settings.message).catch(console.error);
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
      case 'ping':
        sendResponse({ pong: true });
        break;
      case 'start':
        start(msg.settings);
        sendResponse({ isRunning: true, nextFireTime });
        break;
      case 'stop':
        stop();
        sendResponse({ isRunning: false, nextFireTime: null });
        break;
      case 'status':
        sendResponse({ isRunning, nextFireTime });
        break;
    }
    return true;
  });
}
