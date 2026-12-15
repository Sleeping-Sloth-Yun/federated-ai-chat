import { readLocal, writeLocal } from "./local-data.js";

const sidebarKey = "modu-ai-chat-sidebar";
const min = 180;
const max = 400;

export function mountSidebar() {
  const app = document.querySelector("#app");
  const sidebar = document.querySelector("#sidebar");
  const toggle = document.querySelector("#toggle-drawer");
  const backdrop = document.querySelector("#close-drawer");
  const separator = document.querySelector("#sidebar-resizer");
  const compact = matchMedia("(max-width: 720px)");
  const stored = readLocal(sidebarKey, {});
  let width = Number.isFinite(stored.width) ? stored.width : 234;
  let collapsed = stored.collapsed === true;
  let drawerOpen = false;
  let drag;

  function upperBound() {
    return Math.min(max, Math.max(min, app.clientWidth - 345));
  }

  function fit(value) {
    return Math.round(Math.max(min, Math.min(value, upperBound())));
  }

  function render() {
    const visible = compact.matches ? drawerOpen : !collapsed;
    const adjusted = fit(width);
    app.style.setProperty("--sidebar-width", adjusted + "px");
    app.toggleAttribute("data-sidebar-collapsed", !compact.matches && collapsed);
    app.toggleAttribute("data-drawer", compact.matches && drawerOpen);
    backdrop.hidden = !compact.matches || !drawerOpen;
    sidebar.inert = !visible;
    const label = visible ? "사이드바 접기" : "사이드바 열기";
    toggle.setAttribute("aria-label", label);
    toggle.setAttribute("aria-expanded", String(visible));
    toggle.title = label;
    separator.setAttribute("aria-valuenow", String(adjusted));
    separator.setAttribute("aria-valuemax", String(upperBound()));
  }

  function persist() {
    writeLocal(sidebarKey, { width, collapsed });
  }

  function closeDrawer() {
    if (!drawerOpen) return;
    drawerOpen = false;
    render();
  }

  toggle.addEventListener("click", () => {
    if (compact.matches) drawerOpen = !drawerOpen;
    else {
      collapsed = !collapsed;
      persist();
    }
    render();
  });
  backdrop.addEventListener("click", () => {
    closeDrawer();
    toggle.focus();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && drawerOpen && !document.querySelector("dialog[open], :popover-open")) {
      closeDrawer();
      toggle.focus();
    }
  });
  compact.addEventListener("change", () => {
    drawerOpen = false;
    render();
  });
  window.addEventListener("resize", render, { passive: true });

  separator.addEventListener("pointerdown", event => {
    if (event.button !== 0 || drag) return;
    drag = { pointer: event.pointerId, x: event.clientX, starting: fit(width), previous: width };
    separator.setPointerCapture(event.pointerId);
    app.setAttribute("data-sidebar-resizing", "");
  });
  separator.addEventListener("pointermove", event => {
    if (drag?.pointer !== event.pointerId) return;
    width = fit(drag.starting + event.clientX - drag.x);
    render();
  });
  function finishResize(event, cancel = false) {
    if (drag?.pointer !== event.pointerId) return;
    if (cancel) width = drag.previous;
    drag = null;
    app.removeAttribute("data-sidebar-resizing");
    render();
    persist();
  }
  separator.addEventListener("pointerup", event => finishResize(event));
  separator.addEventListener("pointercancel", event => finishResize(event, true));
  separator.addEventListener("lostpointercapture", event => finishResize(event, true));
  separator.addEventListener("keydown", event => {
    const sizes = { ArrowLeft: fit(width) - 16, ArrowRight: fit(width) + 16, Home: min, End: upperBound() };
    if (!Object.hasOwn(sizes, event.key)) return;
    event.preventDefault();
    width = fit(sizes[event.key]);
    render();
    persist();
  });
  render();
  return closeDrawer;
}
