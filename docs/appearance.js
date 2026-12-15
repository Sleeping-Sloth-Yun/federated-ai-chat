import { readLocal, writeLocal } from "./local-data.js";

const settingsKey = "modu-ai-chat-settings";
const defaults = { theme: "dark", gradient: "blue", textSize: "regular", sendKeys: "enter" };

export function mountAppearance() {
  const dialog = document.querySelector("#settings");
  const gradientSettings = document.querySelector("#gradient-settings");
  const hint = document.querySelector("#keyboard-hint");
  const fields = {
    theme: document.querySelector("#theme"),
    gradient: document.querySelector("#gradient-preset"),
    textSize: document.querySelector("#text-size"),
    sendKeys: document.querySelector("#send-keys"),
  };
  const saved = readLocal(settingsKey, {});
  const settings = Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [
    key, [...fields[key].options].some(option => option.value === saved[key]) ? saved[key] : fallback,
  ]));

  function apply() {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.gradient = settings.gradient;
    root.dataset.textSize = settings.textSize;
    gradientSettings.hidden = settings.theme !== "gradient";
    for (const [key, field] of Object.entries(fields)) field.value = settings[key];
    hint.textContent = settings.sendKeys === "enter"
      ? "Enter로 전송 · Shift+Enter로 줄바꿈"
      : "Ctrl/⌘ + Enter로 전송 · Enter로 줄바꿈";
  }

  for (const [key, field] of Object.entries(fields)) {
    field.addEventListener("change", () => {
      settings[key] = field.value;
      apply();
      writeLocal(settingsKey, settings);
    });
  }
  document.querySelector("#restore-settings").addEventListener("click", () => {
    Object.assign(settings, defaults);
    apply();
    writeLocal(settingsKey, settings);
  });
  document.querySelectorAll("[data-open-settings]").forEach(button => {
    button.addEventListener("click", () => dialog.showModal());
  });
  apply();
  return settings;
}
