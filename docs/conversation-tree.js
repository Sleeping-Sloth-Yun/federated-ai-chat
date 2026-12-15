import { readLocal, writeLocal } from "./local-data.js";

const treeKey = "modu-ai-chat-conversations";

export class ConversationDirectory {
  constructor(items = []) {
    this.items = new Map();
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!item || typeof item.id !== "string" || typeof item.name !== "string" || !["folder", "chat"].includes(item.kind)) continue;
      this.items.set(item.id, {
        id: item.id, kind: item.kind, name: item.name.slice(0, 80),
        parentId: typeof item.parentId === "string" ? item.parentId : null,
        draft: typeof item.draft === "string" ? item.draft.slice(0, 2000) : "",
        turns: Array.isArray(item.turns) ? item.turns : [],
      });
    }
    for (const item of this.items.values()) {
      if (!this.canMove(item.id, item.parentId)) item.parentId = null;
    }
  }

  children(parentId) {
    return [...this.items.values()].filter(item => item.parentId === parentId);
  }

  canMove(id, parentId) {
    const visited = new Set([id]);
    while (parentId !== null) {
      const parent = this.items.get(parentId);
      if (parent?.kind !== "folder" || visited.has(parentId)) return false;
      visited.add(parentId);
      parentId = parent.parentId;
    }
    return true;
  }

  add(kind, name, parentId, id = crypto.randomUUID()) {
    if (!["folder", "chat"].includes(kind) || this.items.has(id) || !this.canMove(id, parentId)) throw new Error("추가할 위치를 확인해 주세요.");
    const item = { id, kind, name, parentId, draft: "", turns: [] };
    this.items.set(id, item);
    return item;
  }

  edit(id, name, parentId) {
    const item = this.items.get(id);
    if (!item || !this.canMove(id, parentId)) throw new Error("이동할 위치를 확인해 주세요.");
    Object.assign(item, { name, parentId });
    return item;
  }

  subtree(id) {
    const ids = [];
    const pending = [id];
    while (pending.length) {
      const next = pending.pop();
      ids.push(next);
      for (const child of this.children(next)) pending.push(child.id);
    }
    return ids;
  }

  remove(id) {
    const removed = this.subtree(id);
    for (const key of removed) this.items.delete(key);
    return removed;
  }
}

export function mountConversationTree({ showChat, closeDrawer, focusComposer }) {
  const tree = document.querySelector("#chat-tree");
  const pinnedTree = document.querySelector("#pinned-tree");
  const sectionToggles = {
    pinned: document.querySelector("#pinned-toggle"),
    chats: document.querySelector("#chats-toggle"),
  };
  const addRoot = document.querySelector("#add-root");
  const menu = document.querySelector("#tree-menu");
  const menuChat = document.querySelector("#menu-new-chat");
  const menuFolder = document.querySelector("#menu-new-folder");
  const menuPin = document.querySelector("#menu-pin-folder");
  const menuEdit = document.querySelector("#menu-edit-folder");
  const dialog = document.querySelector("#entry-dialog");
  const entryForm = document.querySelector("#entry-form");
  const entryTitle = document.querySelector("#entry-title");
  const entryName = document.querySelector("#entry-name");
  const entryParent = document.querySelector("#entry-parent");
  const entryLocation = document.querySelector("#entry-location");
  const entrySave = document.querySelector("#save-entry");
  const entryError = document.querySelector("#entry-error");
  const entryDelete = document.querySelector("#delete-entry");
  const stored = readLocal(treeKey, {});
  const directory = new ConversationDirectory(stored.items);
  const openFolders = new Set(Array.isArray(stored.openFolders) ? stored.openFolders.filter(id => directory.items.get(id)?.kind === "folder") : []);
  const pinned = new Set(Array.isArray(stored.pinned) ? stored.pinned.filter(id => directory.items.get(id)?.kind === "folder") : []);
  const sections = { pinned: stored.sections?.pinned !== false, chats: stored.sections?.chats !== false };
  let activeId = directory.items.get(stored.activeId)?.kind === "chat" ? stored.activeId : null;
  let selectedId = directory.items.has(stored.selectedId) ? stored.selectedId : null;
  let editingId = null;
  let creationParent = null;
  let confirmingDelete = false;
  let menuContext;

  function persist() {
    writeLocal(treeKey, { items: [...directory.items.values()], openFolders: [...openFolders], pinned: [...pinned], sections, activeId, selectedId });
  }

  function revealFolder(parentId) {
    while (parentId !== null) {
      openFolders.add(parentId);
      parentId = directory.items.get(parentId).parentId;
    }
  }

  function createButton(className, action, item, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.dataset.action = action;
    button.dataset.id = item.id;
    button.setAttribute("aria-label", label);
    return button;
  }

  function itemElement(item, shortcut = false) {
    const element = document.createElement("li");
    const row = document.createElement("div");
    row.className = "tree-row";
    row.toggleAttribute("data-selected", selectedId === item.id);
    row.toggleAttribute("data-active", activeId === item.id);
    const folder = item.kind === "folder";
    row.toggleAttribute("data-folder", folder);
    const expanded = openFolders.has(item.id);
    if (folder && !shortcut) {
      const toggle = createButton("tree-toggle", "toggle", item, item.name + (expanded ? " 접기" : " 펼치기"));
      const chevron = document.createElement("span");
      chevron.className = "chevron";
      chevron.setAttribute("aria-hidden", "true");
      toggle.append(chevron);
      toggle.setAttribute("aria-expanded", String(expanded));
      row.append(toggle);
    } else row.append(document.createElement("span"));
    const button = createButton("tree-item", shortcut ? "shortcut" : "select", item, item.name + (folder ? " 폴더" : " 대화"));
    if (folder) button.setAttribute("aria-pressed", String(selectedId === item.id));
    else if (activeId === item.id) button.setAttribute("aria-current", "true");
    const icon = document.createElement("span");
    icon.className = folder ? "tree-icon folder-icon" : "tree-icon";
    icon.setAttribute("aria-hidden", "true");
    const name = document.createElement("span");
    name.className = "tree-item-name";
    name.textContent = item.name;
    name.title = item.name;
    button.append(icon, name);
    row.append(button);
    if (folder) {
      const add = createButton("tree-action", "add", item, item.name + "에 추가");
      add.textContent = "＋";
      add.title = "새 항목 추가";
      add.setAttribute("aria-controls", "tree-menu");
      add.setAttribute("aria-expanded", "false");
      row.append(add);
    }
    const options = createButton("tree-action", folder ? "folder-menu" : "edit", item, item.name + (folder ? " 폴더 작업" : " 편집"));
    options.textContent = "⋯";
    options.title = folder ? "폴더 작업" : "대화 편집";
    if (folder) {
      options.setAttribute("aria-controls", "tree-menu");
      options.setAttribute("aria-expanded", "false");
    }
    row.append(options);
    element.append(row);
    if (folder && expanded && !shortcut) {
      const children = directory.children(item.id);
      if (children.length) {
        const list = document.createElement("ul");
        list.append(...children.map(child => itemElement(child)));
        element.append(list);
      }
    }
    return element;
  }

  function render() {
    const focusList = [tree, pinnedTree].find(list => list.contains(document.activeElement));
    const focused = focusList ? { ...document.activeElement.dataset } : null;
    tree.replaceChildren(...directory.children(null).map(item => itemElement(item)));
    pinnedTree.replaceChildren(...[...pinned].map(id => itemElement(directory.items.get(id), true)));
    tree.hidden = !sections.chats;
    pinnedTree.hidden = !sections.pinned;
    for (const [key, button] of Object.entries(sectionToggles)) button.setAttribute("aria-expanded", String(sections[key]));
    if (focused?.id && focused.action) {
      focusList.querySelector('[data-id="' + CSS.escape(focused.id) + '"][data-action="' + CSS.escape(focused.action) + '"]')?.focus();
    }
  }

  function currentParent() {
    const selected = directory.items.get(selectedId);
    return selected?.kind === "folder" ? selected.id : selected?.parentId ?? null;
  }

  function getActive() {
    return directory.items.get(activeId) ?? null;
  }

  function activate(item, focus) {
    activeId = item.id;
    selectedId = item.id;
    revealFolder(item.parentId);
    persist();
    render();
    showChat(item);
    if (focus) {
      closeDrawer();
      focusComposer();
    }
  }

  function createChat(focus = true, parentId = currentParent()) {
    const names = new Set(directory.children(parentId).map(item => item.name));
    let name = "새 대화";
    for (let number = 2; names.has(name); number++) name = "새 대화 " + number;
    const item = directory.add("chat", name, parentId);
    sections.chats = true;
    activate(item, focus);
    return item;
  }

  function folderOptions(excludedId) {
    const options = [new Option("최상위", "")];
    function visit(parentId, path) {
      for (const item of directory.children(parentId)) {
        if (item.kind !== "folder" || item.id === excludedId) continue;
        const optionLabel = [...path, item.name];
        options.push(new Option(optionLabel.join(" / "), item.id));
        visit(item.id, optionLabel);
      }
    }
    visit(null, []);
    return options;
  }

  function openEditor(item, parentId = null) {
    editingId = item?.id ?? null;
    creationParent = parentId;
    confirmingDelete = false;
    entryTitle.textContent = item ? (item.kind === "folder" ? "폴더 편집" : "대화 편집") : "새 폴더";
    entryName.value = item?.name ?? "";
    entryLocation.hidden = !item;
    entryParent.disabled = !item;
    entryParent.replaceChildren(...(item ? folderOptions(editingId) : []));
    if (item) entryParent.value = item.parentId ?? "";
    entrySave.textContent = item ? "저장" : "만들기";
    entryDelete.hidden = !item;
    entryDelete.textContent = "삭제";
    entryError.textContent = "";
    dialog.showModal();
    entryName.focus();
    entryName.select();
  }

  function closeMenu(focus = false) {
    const context = menuContext;
    menuContext = null;
    context?.trigger.setAttribute("aria-expanded", "false");
    if (menu.matches(":popover-open")) menu.hidePopover();
    if (focus && context?.trigger.isConnected) context.trigger.focus();
    return context;
  }

  function openMenu(trigger, type, id = null) {
    const same = menuContext?.trigger === trigger && menu.matches(":popover-open");
    closeMenu();
    if (same) return;
    menuContext = { trigger, id };
    const isCreate = type === "create";
    menuChat.hidden = menuFolder.hidden = !isCreate;
    menuPin.hidden = menuEdit.hidden = isCreate;
    menuPin.textContent = pinned.has(id) ? "고정 해제" : "폴더 고정";
    menu.showPopover();
    trigger.setAttribute("aria-expanded", "true");
    const anchor = trigger.getBoundingClientRect();
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = Math.max(6, Math.min(anchor.right - width, innerWidth - width - 6)) + "px";
    menu.style.top = Math.max(6, anchor.bottom + height + 10 > innerHeight ? anchor.top - height - 4 : anchor.bottom + 4) + "px";
    (isCreate ? menuChat : menuPin).focus({ preventScroll: true });
  }

  menu.addEventListener("toggle", event => {
    if (event.newState === "closed" && !menu.matches(":popover-open")) closeMenu();
  });
  addRoot.addEventListener("click", () => openMenu(addRoot, "create"));
  menuChat.addEventListener("click", () => {
    const context = closeMenu(true);
    if (context) createChat(true, context.id);
  });
  menuFolder.addEventListener("click", () => {
    const context = closeMenu(true);
    if (context) openEditor(null, context.id);
  });
  menuPin.addEventListener("click", () => {
    const context = closeMenu(true);
    if (!context) return;
    if (pinned.has(context.id)) pinned.delete(context.id);
    else {
      pinned.add(context.id);
      sections.pinned = true;
    }
    persist();
    render();
    if (!document.activeElement?.closest(".conversation-nav")) sectionToggles.pinned.focus();
  });
  menuEdit.addEventListener("click", () => {
    const context = closeMenu(true);
    if (context) openEditor(directory.items.get(context.id));
  });

  function handleTreeClick(event) {
    const control = event.target.closest("button[data-action]");
    if (!control) return;
    const item = directory.items.get(control.dataset.id);
    switch (control.dataset.action) {
      case "edit": return openEditor(item);
      case "add": return openMenu(control, "create", item.id);
      case "folder-menu": return openMenu(control, "folder", item.id);
    }
    if (item.kind === "chat") return activate(item, true);
    selectedId = item.id;
    const action = control.dataset.action;
    if (action === "toggle" && openFolders.has(item.id)) openFolders.delete(item.id);
    else {
      revealFolder(item.parentId);
      openFolders.add(item.id);
    }
    if (action === "shortcut") sections.chats = true;
    persist();
    render();
    if (action === "shortcut") {
      const original = tree.querySelector('[data-action="select"][data-id="' + CSS.escape(item.id) + '"]');
      original?.focus({ preventScroll: true });
      original?.scrollIntoView({ block: "nearest" });
    }
  }
  tree.addEventListener("click", handleTreeClick);
  pinnedTree.addEventListener("click", handleTreeClick);
  for (const [key, button] of Object.entries(sectionToggles)) {
    button.addEventListener("click", () => {
      sections[key] = !sections[key];
      persist();
      render();
    });
  }
  dialog.querySelectorAll("[data-close-entry]").forEach(button => button.addEventListener("click", () => dialog.close()));
  entryForm.addEventListener("submit", event => {
    event.preventDefault();
    const name = entryName.value.trim();
    const parentId = editingId ? (entryParent.value || null) : creationParent;
    if (!name) {
      entryError.textContent = "이름을 입력해 주세요.";
      return;
    }
    try {
      const item = editingId ? directory.edit(editingId, name, parentId) : directory.add("folder", name, parentId);
      selectedId = item.id;
      sections.chats = true;
      revealFolder(item.parentId);
      if (item.kind === "folder") openFolders.add(item.id);
      persist();
      dialog.close();
      render();
      if (activeId === item.id) showChat(item);
    } catch (error) {
      entryError.textContent = error.message;
    }
  });
  entryDelete.addEventListener("click", () => {
    if (!editingId) return;
    if (!confirmingDelete) {
      const count = directory.subtree(editingId).length;
      entryError.textContent = count > 1 ? "폴더와 그 안의 항목 " + (count - 1) + "개를 삭제합니다." : "이 항목을 삭제할까요?";
      entryDelete.textContent = "삭제 확인";
      confirmingDelete = true;
      return;
    }
    const parentId = directory.items.get(editingId).parentId;
    const removed = directory.remove(editingId);
    for (const id of removed) {
      openFolders.delete(id);
      pinned.delete(id);
    }
    if (removed.includes(selectedId)) selectedId = parentId;
    if (removed.includes(activeId)) {
      activeId = null;
      showChat(null);
    }
    persist();
    dialog.close();
    render();
    sectionToggles.chats.focus();
  });

  render();
  showChat(getActive());
  return { createChat, getActive, persist, has: id => directory.items.has(id) };
}
