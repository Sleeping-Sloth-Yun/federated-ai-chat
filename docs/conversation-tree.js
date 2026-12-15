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
  const root = document.querySelector("#tree-root");
  const tree = document.querySelector("#chat-tree");
  const empty = document.querySelector("#tree-empty");
  const dialog = document.querySelector("#entry-dialog");
  const entryForm = document.querySelector("#entry-form");
  const entryTitle = document.querySelector("#entry-title");
  const entryName = document.querySelector("#entry-name");
  const entryParent = document.querySelector("#entry-parent");
  const entrySave = document.querySelector("#save-entry");
  const entryError = document.querySelector("#entry-error");
  const entryDelete = document.querySelector("#delete-entry");
  const stored = readLocal(treeKey, {});
  const directory = new ConversationDirectory(stored.items);
  const openFolders = new Set(Array.isArray(stored.openFolders) ? stored.openFolders.filter(id => directory.items.get(id)?.kind === "folder") : []);
  let activeId = directory.items.get(stored.activeId)?.kind === "chat" ? stored.activeId : null;
  let selectedId = directory.items.has(stored.selectedId) ? stored.selectedId : null;
  let editingId = null;
  let confirmingDelete = false;

  function persist() {
    writeLocal(treeKey, { items: [...directory.items.values()], openFolders: [...openFolders], activeId, selectedId });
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

  function itemElement(item) {
    const element = document.createElement("li");
    const row = document.createElement("div");
    row.className = "tree-row";
    row.toggleAttribute("data-selected", selectedId === item.id);
    row.toggleAttribute("data-active", activeId === item.id);
    const folder = item.kind === "folder";
    const expanded = openFolders.has(item.id);
    if (folder) {
      const toggle = createButton("tree-toggle", "toggle", item, item.name + (expanded ? " 접기" : " 펼치기"));
      const chevron = document.createElement("span");
      chevron.className = "chevron";
      chevron.setAttribute("aria-hidden", "true");
      toggle.append(chevron);
      toggle.setAttribute("aria-expanded", String(expanded));
      row.append(toggle);
    } else row.append(document.createElement("span"));
    const button = createButton("tree-item", "select", item, item.name + (folder ? " 폴더" : " 대화"));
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
    const options = createButton("tree-options", "edit", item, item.name + " 편집");
    options.textContent = "⋯";
    row.append(button, options);
    element.append(row);
    if (folder && expanded) {
      const children = directory.children(item.id);
      if (children.length) {
        const list = document.createElement("ul");
        list.append(...children.map(itemElement));
        element.append(list);
      }
    }
    return element;
  }

  function render() {
    const focused = tree.contains(document.activeElement) ? { ...document.activeElement.dataset } : null;
    const items = directory.children(null);
    tree.replaceChildren(...items.map(itemElement));
    empty.hidden = items.length > 0;
    root.setAttribute("aria-pressed", String(selectedId === null));
    if (focused?.id && focused.action) {
      tree.querySelector('[data-id="' + CSS.escape(focused.id) + '"][data-action="' + CSS.escape(focused.action) + '"]')?.focus();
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

  function createChat(focus = true) {
    const parentId = currentParent();
    const names = new Set(directory.children(parentId).map(item => item.name));
    let name = "새 대화";
    for (let number = 2; names.has(name); number++) name = "새 대화 " + number;
    const item = directory.add("chat", name, parentId);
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

  function openEditor(item = null) {
    editingId = item?.id ?? null;
    confirmingDelete = false;
    entryTitle.textContent = item ? (item.kind === "folder" ? "폴더 편집" : "대화 편집") : "새 폴더";
    entryName.value = item?.name ?? "";
    entryParent.replaceChildren(...folderOptions(editingId));
    entryParent.value = (item ? item.parentId : currentParent()) ?? "";
    entrySave.textContent = item ? "저장" : "만들기";
    entryDelete.hidden = !item;
    entryDelete.textContent = "삭제";
    entryError.textContent = "";
    dialog.showModal();
    entryName.focus();
    entryName.select();
  }

  tree.addEventListener("click", event => {
    const control = event.target.closest("button[data-action]");
    if (!control) return;
    const item = directory.items.get(control.dataset.id);
    if (control.dataset.action === "edit") return openEditor(item);
    if (item.kind === "chat") return activate(item, true);
    selectedId = item.id;
    if (control.dataset.action === "toggle" && openFolders.has(item.id)) openFolders.delete(item.id);
    else openFolders.add(item.id);
    persist();
    render();
  });
  root.addEventListener("click", () => {
    selectedId = null;
    persist();
    render();
  });
  document.querySelector("#new-chat").addEventListener("click", () => createChat());
  document.querySelector("#new-folder").addEventListener("click", () => openEditor());
  dialog.querySelectorAll("[data-close-entry]").forEach(button => button.addEventListener("click", () => dialog.close()));
  entryForm.addEventListener("submit", event => {
    event.preventDefault();
    const name = entryName.value.trim();
    const parentId = entryParent.value || null;
    if (!name) {
      entryError.textContent = "이름을 입력해 주세요.";
      return;
    }
    try {
      const item = editingId ? directory.edit(editingId, name, parentId) : directory.add("folder", name, parentId);
      selectedId = item.id;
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
    for (const id of removed) openFolders.delete(id);
    if (removed.includes(selectedId)) selectedId = parentId;
    if (removed.includes(activeId)) {
      activeId = null;
      showChat(null);
    }
    persist();
    dialog.close();
    render();
    root.focus();
  });

  render();
  showChat(getActive());
  return { createChat, getActive, persist, has: id => directory.items.has(id) };
}
