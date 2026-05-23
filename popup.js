let countdownInterval = null;
let currentTabId = null;

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function ensureContentScript(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { action: "ping" });
  } catch {
    // Content script absent (onglet ouvert avant l'install) → on l'injecte
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"],
    });
  }
}

async function getStatus(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { action: "status" });
  } catch {
    return { isRunning: false, nextFireTime: null };
  }
}

function formatCountdown(nextFireTime) {
  if (!nextFireTime) return "--:--";
  const ms = Math.max(0, nextFireTime - Date.now());
  const totalSecs = Math.floor(ms / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function startCountdown(initialNextFireTime) {
  const countdownTime = document.getElementById("countdownTime");
  if (countdownInterval) clearInterval(countdownInterval);
  // Affichage immédiat de la valeur initiale
  countdownTime.textContent = formatCountdown(initialNextFireTime);
  // Puis on poll le content script chaque seconde pour suivre les mises à jour
  countdownInterval = setInterval(async () => {
    if (!currentTabId) return;
    const status = await getStatus(currentTabId);
    if (!status.isRunning) {
      updateUI(false, null);
      return;
    }
    countdownTime.textContent = formatCountdown(status.nextFireTime);
  }, 1000);
}

function stopCountdown() {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
}

function updateUI(isRunning, nextFireTime) {
  const toggleBtn = document.getElementById("toggleBtn");
  const statusBadge = document.getElementById("statusBadge");
  const countdown = document.getElementById("countdown");

  if (isRunning) {
    toggleBtn.textContent = "Arrêter";
    toggleBtn.classList.add("running");
    statusBadge.textContent = "Actif";
    statusBadge.classList.add("active");
    countdown.hidden = false;
    startCountdown(nextFireTime);
  } else {
    toggleBtn.textContent = "Démarrer";
    toggleBtn.classList.remove("running");
    statusBadge.textContent = "Inactif";
    statusBadge.classList.remove("active");
    countdown.hidden = true;
    stopCountdown();
  }
}

function showError(msg) {
  const el = document.getElementById("errorMsg");
  el.textContent = msg;
  el.hidden = false;
}

function clearError() {
  document.getElementById("errorMsg").hidden = true;
}

document.addEventListener("DOMContentLoaded", async () => {
  const tab = await getActiveTab();
  currentTabId = tab.id;

  if (!tab.url?.includes("twitch.tv")) {
    document.getElementById("notTwitch").hidden = false;
    document.getElementById("form").hidden = true;
    return;
  }

  // Charger les paramètres sauvegardés
  const saved = await chrome.storage.local.get([
    "message",
    "minMinutes",
    "maxMinutes",
  ]);
  if (saved.message) document.getElementById("message").value = saved.message;
  if (saved.minMinutes)
    document.getElementById("minMinutes").value = saved.minMinutes;
  if (saved.maxMinutes)
    document.getElementById("maxMinutes").value = saved.maxMinutes;

  // Injecter le content script si l'onglet était déjà ouvert avant l'install
  await ensureContentScript(tab.id);
  const status = await getStatus(tab.id);
  updateUI(status.isRunning, status.nextFireTime);

  document.getElementById("toggleBtn").addEventListener("click", async () => {
    clearError();

    const message = document.getElementById("message").value.trim();
    const minMinutes = parseFloat(document.getElementById("minMinutes").value);
    const maxMinutes = parseFloat(document.getElementById("maxMinutes").value);

    if (!message) return showError("Entrez un message à envoyer.");
    if (isNaN(minMinutes) || isNaN(maxMinutes) || minMinutes <= 0)
      return showError("Intervalles invalides.");
    if (minMinutes >= maxMinutes)
      return showError("Le minimum doit être inférieur au maximum.");

    await chrome.storage.local.set({ message, minMinutes, maxMinutes });

    try {
      const currentStatus = await getStatus(tab.id);
      if (currentStatus.isRunning) {
        await chrome.tabs.sendMessage(tab.id, { action: "stop" });
        updateUI(false, null);
      } else {
        const res = await chrome.tabs.sendMessage(tab.id, {
          action: "start",
          settings: { message, minMinutes, maxMinutes },
        });
        updateUI(true, res?.nextFireTime ?? null);
      }
    } catch (err) {
      showError(
        "Impossible de communiquer avec l'onglet Twitch. Rechargez la page.",
      );
      console.error("[TwitchTimer]", err);
    }
  });
});
