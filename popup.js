const MAX_MESSAGES = 4;

let countdownInterval = null;
let currentTabId = null;

// ── Helpers onglet ────────────────────────────────────────────────────────────

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function ensureContentScript(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { action: "ping" });
  } catch {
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

// ── Countdown ─────────────────────────────────────────────────────────────────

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
  countdownTime.textContent = formatCountdown(initialNextFireTime);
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

// ── UI état global ────────────────────────────────────────────────────────────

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

// ── Gestion des messages ──────────────────────────────────────────────────────

function getMessageCount() {
  return document.querySelectorAll(".message-row").length;
}

function updateMessageControls() {
  const count = getMessageCount();
  document.getElementById("msgCount").textContent =
    `${count} / ${MAX_MESSAGES}`;
  document.getElementById("addMsgBtn").disabled = count >= MAX_MESSAGES;
  document.getElementById("removeMsgBtn").disabled = count <= 1;
  document.getElementById("messagesHint").hidden = count <= 1;
}

function createMessageRow(index, value = "") {
  const row = document.createElement("div");
  row.className = "message-row";
  row.dataset.index = index;

  const badge = document.createElement("div");
  badge.className = "message-index";
  badge.textContent = index;

  const ta = document.createElement("textarea");
  ta.rows = 2;
  ta.placeholder =
    index === 1
      ? "Votre message à envoyer..."
      : `Message alternatif ${index}...`;
  ta.value = value;
  ta.dataset.msgIndex = index;

  row.appendChild(badge);
  row.appendChild(ta);
  return row;
}

function renderMessages(messages) {
  const list = document.getElementById("messagesList");
  list.innerHTML = "";
  const count = Math.max(1, Math.min(MAX_MESSAGES, messages.length));
  for (let i = 0; i < count; i++) {
    list.appendChild(createMessageRow(i + 1, messages[i] ?? ""));
  }
  updateMessageControls();
}

function addMessage() {
  const count = getMessageCount();
  if (count >= MAX_MESSAGES) return;
  document
    .getElementById("messagesList")
    .appendChild(createMessageRow(count + 1, ""));
  updateMessageControls();
}

function removeMessage() {
  const list = document.getElementById("messagesList");
  const rows = list.querySelectorAll(".message-row");
  if (rows.length <= 1) return;
  list.removeChild(rows[rows.length - 1]);
  updateMessageControls();
}

function getMessages() {
  return Array.from(document.querySelectorAll(".message-row textarea"))
    .map((ta) => ta.value.trim())
    .filter((v) => v.length > 0);
}

// ── Init ──────────────────────────────────────────────────────────────────────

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
    "messages",
    "minMinutes",
    "maxMinutes",
  ]);

  // Compat ascendante : si l'ancienne clé "message" (string) existe
  let savedMessages = saved.messages;
  if (!savedMessages) {
    const legacy = await chrome.storage.local.get(["message"]);
    savedMessages = legacy.message ? [legacy.message] : [""];
  }

  renderMessages(savedMessages);
  if (saved.minMinutes)
    document.getElementById("minMinutes").value = saved.minMinutes;
  if (saved.maxMinutes)
    document.getElementById("maxMinutes").value = saved.maxMinutes;

  // Boutons +/−
  document.getElementById("addMsgBtn").addEventListener("click", addMessage);
  document
    .getElementById("removeMsgBtn")
    .addEventListener("click", removeMessage);

  await ensureContentScript(tab.id);
  const status = await getStatus(tab.id);
  updateUI(status.isRunning, status.nextFireTime);

  // ── Toggle démarrer / arrêter ─────────────────────────────────────────────
  document.getElementById("toggleBtn").addEventListener("click", async () => {
    clearError();

    const messages = getMessages();
    const minMinutes = parseFloat(document.getElementById("minMinutes").value);
    const maxMinutes = parseFloat(document.getElementById("maxMinutes").value);

    if (messages.length === 0)
      return showError("Entrez au moins un message à envoyer.");
    if (isNaN(minMinutes) || isNaN(maxMinutes) || minMinutes <= 0)
      return showError("Intervalles invalides.");
    if (minMinutes >= maxMinutes)
      return showError("Le minimum doit être inférieur au maximum.");

    await chrome.storage.local.set({ messages, minMinutes, maxMinutes });

    try {
      const currentStatus = await getStatus(tab.id);
      if (currentStatus.isRunning) {
        await chrome.tabs.sendMessage(tab.id, { action: "stop" });
        updateUI(false, null);
      } else {
        const res = await chrome.tabs.sendMessage(tab.id, {
          action: "start",
          settings: { messages, minMinutes, maxMinutes },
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
