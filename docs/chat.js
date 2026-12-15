const form = document.querySelector("#composer");
const input = document.querySelector("#message");
const sendButton = document.querySelector("#send");
const newChatButtons = document.querySelectorAll("[data-new-chat]");
const requestStatus = document.querySelector("#request-status");
const welcome = document.querySelector("#welcome");
const messages = document.querySelector("#messages");
const conversation = document.querySelector("#conversation");
const connections = document.querySelector("#connections");
const connectionSummary = connections.querySelector("summary");
const connectionCount = document.querySelector("#connection-count");
const connectionDot = document.querySelector("#connection-dot");
const composerDot = document.querySelector("#composer-dot");
const showConnections = document.querySelector("#show-connections");
const serviceRows = [...document.querySelectorAll("[data-service]")];
const settingsDialog = document.querySelector("#settings");
const settingsFields = {
  theme: document.querySelector("#theme"),
  textSize: document.querySelector("#text-size"),
  sendKeys: document.querySelector("#send-keys"),
};

const settingsKey = "modu-ai-chat-settings";
const defaultSettings = { theme: "dark", textSize: "regular", sendKeys: "enter" };
const statusLabels = {
  healthy: "좋음",
  degraded: "나쁨",
  maintenance: "점검",
  error: "오류",
  outage: "장애",
  disconnected: "끊김",
};
const usesLocalApi = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const statusEndpoint = usesLocalApi ? "./api/status" : "./service-status.json";
let requestInProgress = false;
let statusRequest;
let chatAvailable = false;
let history = [];

const settings = readSettings();
applySettings();

function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey)) ?? {};
    return Object.fromEntries(Object.entries(defaultSettings).map(([key, fallback]) => [
      key, [...settingsFields[key].options].some(option => option.value === saved[key]) ? saved[key] : fallback,
    ]));
  } catch {
    return { ...defaultSettings };
  }
}

function applySettings() {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.textSize = settings.textSize;
  for (const [key, field] of Object.entries(settingsFields)) field.value = settings[key];
  document.querySelector("#keyboard-hint").textContent = settings.sendKeys === "enter"
    ? "Enter로 전송 · Shift+Enter로 줄바꿈"
    : "Ctrl/⌘ + Enter로 전송 · Enter로 줄바꿈";
}

function saveSettings() {
  applySettings();
  try {
    localStorage.setItem(settingsKey, JSON.stringify(settings));
  } catch {
    // Settings remain active for this page if browser storage is unavailable.
  }
}

for (const [key, field] of Object.entries(settingsFields)) {
  field.addEventListener("change", () => {
    settings[key] = field.value;
    saveSettings();
  });
}
document.querySelector("#restore-settings").addEventListener("click", () => {
  Object.assign(settings, defaultSettings);
  saveSettings();
});
document.querySelectorAll("[data-open-settings]").forEach(button => {
  button.addEventListener("click", () => {
    connections.open = false;
    settingsDialog.showModal();
  });
});

function updateSendButton() {
  sendButton.disabled = requestInProgress || !chatAvailable || !input.value.trim();
}

function renderServiceStatus(data) {
  const rows = Array.isArray(data?.services) ? data.services : [];
  const statuses = new Map(rows.map(row => [row?.id, row?.status]));
  let connected = 0;
  for (const service of serviceRows) {
    const reported = statuses.get(service.dataset.service);
    const status = Object.hasOwn(statusLabels, reported) ? reported : "disconnected";
    if (status === "healthy" || status === "degraded") connected++;
    const chip = service.querySelector("[data-service-status]");
    chip.className = "status-chip " + status;
    chip.textContent = statusLabels[status];
  }
  chatAvailable = usesLocalApi && connected > 0 && data?.chatAvailable === true;
  connectionCount.textContent = connected + " / " + serviceRows.length;
  connectionCount.setAttribute("aria-label", "응답 가능한 서비스 " + connected + "개, 전체 " + serviceRows.length + "개");
  connections.style.setProperty("--connected-progress", (connected * 100 / serviceRows.length) + "%");
  connectionDot.className = "status-dot " + (connected > 0 ? "healthy" : "disconnected");
  composerDot.className = "status-dot " + (chatAvailable ? "healthy" : "disconnected");
  document.querySelector("#connection-hint-text").textContent = chatAvailable
    ? "공식 서비스 연결됨"
    : "연결된 공식 서비스 없음";
  document.querySelector("#welcome-status").textContent = chatAvailable
    ? "질문을 입력해 연결된 서비스와 대화를 시작하세요."
    : "공식 API가 연결되면 여기에서 대화할 수 있습니다.";
  showConnections.hidden = chatAvailable;
  updateSendButton();
}

function refreshServiceStatus() {
  if (statusRequest) return statusRequest;
  statusRequest = fetch(statusEndpoint, { cache: "no-store", signal: AbortSignal.timeout(6000) })
    .then(response => {
      if (!response.ok) throw new Error("연동 상태를 확인할 수 없습니다.");
      return response.json();
    })
    .then(renderServiceStatus)
    .catch(() => renderServiceStatus(null))
    .finally(() => { statusRequest = null; });
  return statusRequest;
}

connections.addEventListener("toggle", () => {
  showConnections.setAttribute("aria-expanded", String(connections.open));
  if (connections.open) void refreshServiceStatus();
});
showConnections.addEventListener("click", () => {
  connections.open = true;
  connectionSummary.focus();
});
document.querySelector("#close-connections").addEventListener("click", () => {
  connections.open = false;
  connectionSummary.focus();
});
document.addEventListener("click", event => {
  if (connections.open && !connections.contains(event.target) && !showConnections.contains(event.target)) {
    connections.open = false;
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && connections.open) {
    connections.open = false;
    connectionSummary.focus();
  }
});

function appendMessage({ sender, text, user = false }) {
  const item = document.createElement("li");
  item.className = user ? "message user" : "message";
  const label = document.createElement("p");
  label.className = "message-meta";
  label.textContent = sender;
  const body = document.createElement("p");
  body.className = "message-body";
  body.textContent = text;
  item.append(label, body);
  messages.append(item);
  messages.hidden = false;
  welcome.hidden = true;
  conversation.scrollTop = conversation.scrollHeight;
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const message = input.value.trim();
  if (requestInProgress || !chatAvailable || !message) return;
  const nextHistory = [...history, message].slice(-8);
  requestInProgress = true;
  input.readOnly = true;
  newChatButtons.forEach(button => { button.disabled = true; });
  updateSendButton();
  requestStatus.textContent = "응답을 기다리는 중입니다.";
  try {
    const response = await fetch("./api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: nextHistory, mode: "auto" }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error("채팅에 응답할 수 없습니다.");
    const reply = await response.json();
    if (typeof reply?.agent !== "string" || typeof reply.text !== "string") throw new Error("응답 형식 오류");
    history = nextHistory;
    appendMessage({ sender: "나", text: message, user: true });
    appendMessage({ sender: reply.agent, text: reply.text });
    input.value = "";
    requestStatus.textContent = "";
  } catch {
    requestStatus.textContent = "메시지를 보내지 못했습니다. 연동 상태를 확인해 주세요.";
    void refreshServiceStatus();
  } finally {
    requestInProgress = false;
    input.readOnly = false;
    newChatButtons.forEach(button => { button.disabled = false; });
    updateSendButton();
    input.focus({ preventScroll: true });
  }
});

input.addEventListener("input", updateSendButton);
input.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229 || sendButton.disabled) return;
  const modified = event.ctrlKey || event.metaKey;
  if ((settings.sendKeys === "modifier") !== modified) return;
  event.preventDefault();
  form.requestSubmit();
});
newChatButtons.forEach(button => {
  button.addEventListener("click", () => {
    history = [];
    messages.replaceChildren();
    messages.hidden = true;
    welcome.hidden = false;
    input.value = "";
    requestStatus.textContent = "";
    updateSendButton();
    input.focus();
  });
});

void refreshServiceStatus();
