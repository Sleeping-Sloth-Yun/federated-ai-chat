import { getDemoReply } from "./demo-chat.js";

const form = document.querySelector("#composer");
const input = document.querySelector("#message");
const mode = document.querySelector("#mode");
const sendButton = document.querySelector("#send");
const newChatButton = document.querySelector("#new-chat");
const status = document.querySelector("#request-status");
const welcome = document.querySelector("#welcome");
const messages = document.querySelector("#messages");
const conversation = document.querySelector("#conversation");
const usesLocalApi = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
let history = [];
let pending = false;

if (usesLocalApi) document.querySelector("#transport-label").textContent = "Java 데모 API";

function appendMessage({ sender, text, review, user = false }) {
  const item = document.createElement("li");
  item.className = user ? "message user" : "message";
  const label = document.createElement("p");
  label.className = "message-meta";
  label.textContent = sender;
  const body = document.createElement("p");
  body.className = "bubble";
  body.textContent = text;
  item.append(label, body);
  if (review) {
    const note = document.createElement("p");
    note.className = "review-note";
    note.textContent = review;
    item.append(note);
  }
  messages.append(item);
  conversation.scrollTop = conversation.scrollHeight;
  return item;
}

async function requestReply(chatRequest) {
  if (!usesLocalApi) return getDemoReply(chatRequest);
  const response = await fetch("./api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(chatRequest),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("로컬 데모 API에 요청하지 못했습니다. 다시 시도해 주세요.");
  return response.json();
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const message = input.value.trim();
  if (pending || !message) return;
  const chatRequest = { messages: [...history, message].slice(-8), mode: mode.value };
  pending = true;
  sendButton.disabled = true;
  newChatButton.disabled = true;
  input.readOnly = true;
  status.textContent = "";
  welcome.hidden = true;
  const userMessage = appendMessage({ sender: "나", text: message, user: true });
  try {
    const reply = await requestReply(chatRequest);
    history = chatRequest.messages;
    input.value = "";
    appendMessage({ sender: reply.agent + " · 모의 응답", text: reply.text, review: reply.review });
  } catch {
    userMessage.remove();
    welcome.hidden = messages.childElementCount > 0;
    status.textContent = "응답을 불러오지 못했습니다. 메시지를 다시 보내 주세요.";
  } finally {
    pending = false;
    sendButton.disabled = false;
    newChatButton.disabled = false;
    input.readOnly = false;
    input.focus({ preventScroll: true });
  }
});

input.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (!pending) form.requestSubmit();
});

newChatButton.addEventListener("click", () => {
  history = [];
  messages.replaceChildren();
  welcome.hidden = false;
  input.value = "";
  status.textContent = "";
  input.focus();
});

document.querySelectorAll(".example").forEach(button => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt;
    input.focus();
  });
});
