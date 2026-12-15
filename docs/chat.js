import { mountAppearance } from "./appearance.js";
import { mountConversationTree } from "./conversation-tree.js";

const form = document.querySelector("#composer");
const input = document.querySelector("#message");
const sendButton = document.querySelector("#send");
const requestStatus = document.querySelector("#request-status");
const welcome = document.querySelector("#welcome");
const messages = document.querySelector("#messages");
const conversation = document.querySelector("#conversation");
const composerDot = document.querySelector("#composer-dot");
const showConnections = document.querySelector("#show-connections");
const serviceRows = [...document.querySelectorAll("[data-service]")];
const app = document.querySelector("#app");
const drawerToggle = document.querySelector("#toggle-drawer");
const drawerBackdrop = document.querySelector("#close-drawer");
const connectionWindow = document.querySelector("#connection-window");
const connectionToggle = document.querySelector("#toggle-connections");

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
let requestingId = null;
let chatAvailable = false;
let statusRequest;
let currentChat = null;

function setDrawer(open) {
  app.toggleAttribute("data-drawer", open);
  drawerToggle.setAttribute("aria-expanded", String(open));
  drawerBackdrop.hidden = !open;
}

function closeDrawer() {
  setDrawer(false);
}

drawerToggle.addEventListener("click", () => setDrawer(!app.hasAttribute("data-drawer")));
drawerBackdrop.addEventListener("click", () => {
  closeDrawer();
  drawerToggle.focus();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && app.hasAttribute("data-drawer") && !document.querySelector("dialog[open]")) {
    closeDrawer();
    drawerToggle.focus();
  }
});
matchMedia("(min-width: 721px)").addEventListener("change", event => { if (event.matches) closeDrawer(); });

const preferences = mountAppearance();
const directory = mountConversationTree({ showChat, closeDrawer, focusComposer: () => input.focus() });
connectionWindow.addEventListener("toggle", () => {
  showConnections.setAttribute("aria-expanded", String(connectionWindow.open));
  if (connectionWindow.open) void refreshServiceStatus();
});
showConnections.addEventListener("click", () => {
  connectionWindow.open = true;
  connectionToggle.focus();
});
document.querySelector("#close-connections").addEventListener("click", () => {
  connectionWindow.open = false;
  connectionToggle.focus();
});
document.addEventListener("click", event => {
  if (connectionWindow.open && !connectionWindow.contains(event.target) && !showConnections.contains(event.target)) {
    connectionWindow.open = false;
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && connectionWindow.open && !document.querySelector("dialog[open]")) {
    connectionWindow.open = false;
    connectionToggle.focus();
  }
});
void refreshServiceStatus();

function updateComposer() {
  input.readOnly = requestingId !== null && requestingId === currentChat?.id;
  sendButton.disabled = requestingId !== null || !chatAvailable || !input.value.trim();
}

function renderServiceStatus(data) {
  const rows = Array.isArray(data?.services) ? data.services : [];
  const statuses = new Map(rows.map(row => [row?.id, row?.status]));
  let canRespond = false;
  for (const service of serviceRows) {
    const reported = statuses.get(service.dataset.service);
    const status = Object.hasOwn(statusLabels, reported) ? reported : "disconnected";
    canRespond ||= status === "healthy" || status === "degraded";
    const chip = service.querySelector("[data-service-status]");
    chip.className = "status-chip " + status;
    chip.textContent = statusLabels[status];
  }
  chatAvailable = usesLocalApi && canRespond && data?.chatAvailable === true;
  composerDot.className = "status-dot " + (chatAvailable ? "healthy" : "disconnected");
  document.querySelector("#connection-hint-text").textContent = chatAvailable
    ? "공식 서비스 연결됨"
    : "연결된 공식 서비스 없음";
  document.querySelector("#welcome-status").textContent = chatAvailable
    ? "질문을 입력해 연결된 서비스와 대화를 시작하세요."
    : "공식 API가 연결되면 여기에서 대화할 수 있습니다.";
  showConnections.hidden = chatAvailable;
  updateComposer();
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

function messageElement({ sender, text, user = false }) {
  const item = document.createElement("li");
  item.className = user ? "message user" : "message";
  const label = document.createElement("p");
  label.className = "message-meta";
  label.textContent = sender;
  const body = document.createElement("p");
  body.className = "message-body";
  body.textContent = text;
  item.append(label, body);
  return item;
}

function showChat(chat) {
  currentChat = chat;
  document.querySelector("#active-chat-name").textContent = chat?.name ?? "대화";
  input.value = chat?.draft ?? "";
  const turns = (chat?.turns ?? []).filter(turn => typeof turn?.question === "string" && typeof turn?.answer === "string");
  messages.replaceChildren(...turns.flatMap(turn => [
    messageElement({ sender: "나", text: turn.question, user: true }),
    messageElement({ sender: turn.agent, text: turn.answer }),
  ]));
  messages.hidden = !turns.length;
  welcome.hidden = turns.length > 0;
  conversation.scrollTop = conversation.scrollHeight;
  requestStatus.textContent = chat && requestingId === chat.id ? "응답을 기다리는 중입니다." : "";
  updateComposer();
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const message = input.value.trim();
  if (requestingId !== null || !chatAvailable || !message) return;
  const chat = currentChat ?? directory.createChat(false);
  const history = chat.turns.map(turn => turn?.question).filter(text => typeof text === "string");
  requestingId = chat.id;
  updateComposer();
  requestStatus.textContent = "응답을 기다리는 중입니다.";
  try {
    const response = await fetch("./api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [...history, message].slice(-8), mode: "auto" }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error("채팅에 응답할 수 없습니다.");
    const reply = await response.json();
    if (typeof reply?.agent !== "string" || typeof reply.text !== "string") throw new Error("응답 형식 오류");
    if (directory.has(chat.id)) {
      chat.turns.push({ question: message, agent: reply.agent, answer: reply.text });
      chat.draft = "";
      directory.persist();
    }
    if (currentChat?.id === chat.id) showChat(chat);
  } catch {
    if (currentChat?.id === chat.id) requestStatus.textContent = "메시지를 보내지 못했습니다. 연동 상태를 확인해 주세요.";
    void refreshServiceStatus();
  } finally {
    requestingId = null;
    if (currentChat?.id === chat.id && requestStatus.textContent === "응답을 기다리는 중입니다.") requestStatus.textContent = "";
    updateComposer();
  }
});

input.addEventListener("input", () => {
  const draft = input.value;
  if (!currentChat && draft.trim()) {
    directory.createChat(false);
    input.value = draft;
  }
  if (currentChat) {
    currentChat.draft = draft;
    directory.persist();
  }
  updateComposer();
});
input.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229 || sendButton.disabled) return;
  const modified = event.ctrlKey || event.metaKey;
  if ((preferences.sendKeys === "modifier") !== modified) return;
  event.preventDefault();
  form.requestSubmit();
});
