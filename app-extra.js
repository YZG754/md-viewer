// ---------- v1.2: editor, settings, export, focus, mermaid/katex ----------
const editorPane = document.getElementById("editor-pane");
const editorEl = document.getElementById("editor");
const gutterEl = document.getElementById("editor-gutter");
const stripeEl = document.getElementById("editor-line-stripe");
const editToolbar = document.getElementById("edit-toolbar");
const statusBar = document.getElementById("status-bar");
let editing = false;
let dirty = false;
let savedContent = "";
let lastSavedAt = 0;
let previewTimer = null;
let draftTimer = null;
let syncingScroll = false;

const FONT_STACKS = {
  system: '-apple-system,"Segoe UI","Microsoft YaHei",sans-serif',
  yahei: '"Microsoft YaHei","PingFang SC",sans-serif',
  songti: '"SimSun","Songti SC",serif',
  kaiti: '"KaiTi","STKaiti",serif',
  mono: 'Consolas,"JetBrains Mono","Microsoft YaHei",monospace',
};
const VIEW_DEFAULTS = { preset: "dark", font: "system", fontSize: 16, lineHeight: 1.8, width: 820 };
let viewSettings = { ...VIEW_DEFAULTS };

function applyViewSettings(persist = true) {
  const root = document.documentElement;
  root.dataset.theme = viewSettings.preset;
  root.style.setProperty("--reader-font-size", viewSettings.fontSize + "px");
  root.style.setProperty("--reader-line-height", viewSettings.lineHeight);
  root.style.setProperty("--reader-width", viewSettings.width + "px");
  root.style.setProperty("--reader-font", FONT_STACKS[viewSettings.font] || FONT_STACKS.system);
  document.getElementById("btn-theme").textContent = viewSettings.preset === "dark" ? "☀️" : "🌙";
  document.getElementById("set-preset").value = viewSettings.preset;
  document.getElementById("set-font").value = viewSettings.font;
  document.getElementById("set-fontsize").value = viewSettings.fontSize;
  document.getElementById("set-lineheight").value = viewSettings.lineHeight;
  document.getElementById("set-width").value = viewSettings.width;
  document.getElementById("set-fontsize-val").textContent = viewSettings.fontSize + "px";
  document.getElementById("set-lineheight-val").textContent = Number(viewSettings.lineHeight).toFixed(2);
  document.getElementById("set-width-val").textContent = viewSettings.width + "px";
  if (persist) {
    window.api.setViewSettings(viewSettings).catch(() => {});
    window.api.setTheme(viewSettings.preset === "light" ? "light" : "dark").catch(() => {});
  }
}

// Theme button cycles dark -> light -> sepia, kept in sync with settings.
document.getElementById("btn-theme").addEventListener("click", () => {
  const order = ["dark", "light", "sepia"];
  viewSettings.preset = order[(order.indexOf(viewSettings.preset) + 1) % order.length];
  applyViewSettings();
  if (currentPath) renderMarkdown(editorEl.value || savedContent, currentPath);
}, true);

const settingsPanel = document.getElementById("settings-panel");
document.getElementById("btn-settings").addEventListener("click", () => {
  settingsPanel.hidden = !settingsPanel.hidden;
});
document.getElementById("settings-close").addEventListener("click", () => { settingsPanel.hidden = true; });
document.getElementById("settings-reset").addEventListener("click", () => {
  viewSettings = { ...VIEW_DEFAULTS };
  applyViewSettings();
});
[["set-preset", "preset"], ["set-font", "font"]].forEach(([id, key]) => {
  document.getElementById(id).addEventListener("change", (e) => {
    viewSettings[key] = e.target.value;
    applyViewSettings();
  });
});
[["set-fontsize", "fontSize"], ["set-lineheight", "lineHeight"], ["set-width", "width"]].forEach(([id, key]) => {
  document.getElementById(id).addEventListener("input", (e) => {
    viewSettings[key] = Number(e.target.value);
    applyViewSettings();
  });
});

// ---------- Modal helper ----------
function showModal(title, bodyHtml, actions) {
  return new Promise((resolve) => {
    const mask = document.getElementById("modal-mask");
    document.getElementById("modal-title").textContent = title;
    document.getElementById("modal-body").innerHTML = bodyHtml;
    const box = document.getElementById("modal-actions");
    box.innerHTML = "";
    actions.forEach(({ label, value, primary }) => {
      const b = document.createElement("button");
      b.textContent = label;
      if (primary) b.className = "primary";
      b.addEventListener("click", () => { mask.hidden = true; resolve(value); });
      box.appendChild(b);
    });
    mask.hidden = false;
  });
}

const SHORTCUTS = [
  ["Ctrl+O", "打开文件"], ["Ctrl+N", "新建文档"], ["Ctrl+Shift+N", "新窗口"],
  ["Ctrl+S", "保存"], ["Ctrl+Shift+S", "另存为"], ["Ctrl+E", "编辑 / 预览切换"],
  ["Ctrl+F", "页内查找"], ["Ctrl+H", "查找替换（编辑时）"],
  ["Ctrl+B / Ctrl+I", "加粗 / 斜体（编辑时）"], ["Ctrl+K", "插入链接（编辑时）"],
  ["Tab / Shift+Tab", "缩进 / 反缩进（编辑时）"],
  ["Ctrl+,", "查看样式设置"], ["F9", "专注模式"], ["?", "快捷键一览"], ["Esc", "关闭查找 / 面板"],
];
function showHelp() {
  const rows = SHORTCUTS.map(([k, d]) => `<tr><td>${k}</td><td>${d}</td></tr>`).join("");
  showModal("快捷键一览", `<table>${rows}</table>`, [{ label: "知道了", value: true, primary: true }]);
}
document.getElementById("btn-help").addEventListener("click", showHelp);

// ---------- Dirty state ----------
function setDirty(value) {
  dirty = value;
  window.__mdDirty = value;
  window.api.setDirty(value).catch(() => {});
  document.getElementById("status-dirty").textContent = value ? "● 未保存" : "";
  const titleEl = document.getElementById("content-title");
  const base = titleEl.textContent.replace(/^● /, "");
  titleEl.textContent = (value ? "● " : "") + base;
  document.getElementById("btn-save").hidden = !editing && !value;
}

async function confirmDiscardIfDirty() {
  if (!dirty) return true;
  const choice = await showModal("有未保存的修改", "当前文档还没保存，怎么办？", [
    { label: "保存", value: "save", primary: true },
    { label: "不保存", value: "discard" },
    { label: "取消", value: "cancel" },
  ]);
  if (choice === "cancel") return false;
  if (choice === "save") return saveCurrent();
  await window.api.draftClear(currentPath).catch(() => {});
  setDirty(false);
  return true;
}

window.api.onConfirmClose(async () => {
  if (await confirmDiscardIfDirty()) window.api.forceClose();
});

// ---------- Open file wrapper: dirty guard, editor sync, scroll restore, draft ----------
const _openFile = openFile;
openFile = async function (filePath) {
  if (filePath !== currentPath && !(await confirmDiscardIfDirty())) return;
  await _openFile(filePath);
  if (!currentPath) return;
  try {
    const result = await window.api.readFile(currentPath);
    savedContent = result.content;
    editorEl.value = result.content;
  } catch { /* ignore */ }
  setDirty(false);
  updateEditorChrome();
  // Draft recovery
  const draft = await window.api.draftLoad(currentPath).catch(() => null);
  if (draft && draft.content && draft.content !== savedContent) {
    const restore = await showModal("发现未保存草稿",
      `这份文件有一份 ${new Date(draft.time).toLocaleString()} 的未保存草稿，恢复吗？`, [
        { label: "恢复草稿", value: true, primary: true },
        { label: "丢弃", value: false },
      ]);
    if (restore) {
      editorEl.value = draft.content;
      setEditing(true);
      setDirty(true);
      schedulePreview();
    } else {
      await window.api.draftClear(currentPath).catch(() => {});
    }
  }
  // Scroll restore
  const settings = await window.api.getSettings().catch(() => null);
  const top = settings && settings.scrollPositions ? settings.scrollPositions[currentPath] : 0;
  if (top) document.getElementById("content").scrollTop = top;
  markMissingRecent();
};

// Recent files that no longer exist: grey out, click removes.
async function markMissingRecent() {
  const list = await window.api.listRecent().catch(() => []);
  if (!list.length) return;
  const exists = await window.api.checkExists(list).catch(() => ({}));
  document.querySelectorAll("#recent-list li").forEach((li) => {
    const p = li.title;
    if (p && exists[p] === false) {
      li.classList.add("recent-missing");
      li.title = p + "（文件不存在，点击移除）";
      li.onclick = async (e) => {
        e.stopPropagation();
        const kept = list.filter((x) => x !== p);
        // Rebuild recent via addRecent ordering trick: clear by re-adding kept reversed.
        for (const k of [...kept].reverse()) await window.api.addRecent(k).catch(() => {});
        refreshRecent().then(markMissingRecent);
      };
    }
  });
}

// Scroll position memory
let scrollSaveTimer = null;
document.getElementById("content").addEventListener("scroll", (e) => {
  if (!currentPath || syncingScroll) return;
  clearTimeout(scrollSaveTimer);
  const top = e.target.scrollTop;
  scrollSaveTimer = setTimeout(() => window.api.setScroll(currentPath, top).catch(() => {}), 500);
  // Editor scroll sync (proportional)
  if (editing) {
    const c = e.target;
    const ratio = c.scrollTop / Math.max(1, c.scrollHeight - c.clientHeight);
    syncingScroll = true;
    editorEl.scrollTop = ratio * (editorEl.scrollHeight - editorEl.clientHeight);
    syncGutter();
    syncingScroll = false;
  }
});

// ---------- Editor ----------
function setEditing(on) {
  editing = on;
  editorPane.hidden = !on;
  editToolbar.hidden = !on;
  statusBar.hidden = !on;
  document.getElementById("btn-edit").textContent = on ? "👁 预览" : "✏️ 编辑";
  document.getElementById("btn-save").hidden = !on && !dirty;
  if (on) { updateEditorChrome(); editorEl.focus(); }
}
document.getElementById("btn-edit").addEventListener("click", () => setEditing(!editing));
document.getElementById("btn-save").addEventListener("click", () => saveCurrent());

function updateEditorChrome() {
  const lines = editorEl.value.split("\n").length;
  const pos = editorEl.selectionStart || 0;
  const before = editorEl.value.slice(0, pos);
  const line = before.split("\n").length;
  const col = pos - before.lastIndexOf("\n");
  let gutter = "";
  for (let i = 1; i <= lines; i++) gutter += `<div class="${i === line ? "cur" : ""}">${i}</div>`;
  gutterEl.innerHTML = gutter;
  gutterEl.scrollTop = editorEl.scrollTop;
  const lineHeight = 13.5 * 1.65;
  stripeEl.style.top = (20 + (line - 1) * lineHeight - editorEl.scrollTop) + "px";
  stripeEl.style.height = lineHeight + "px";
  const chars = editorEl.value.replace(/\s/g, "").length;
  document.getElementById("status-pos").textContent = `行 ${line}，列 ${col}`;
  document.getElementById("status-count").textContent = `${lines} 行 · ${chars} 字`;
}
function syncGutter() { gutterEl.scrollTop = editorEl.scrollTop; updateEditorChrome(); }

function schedulePreview() {
  clearTimeout(previewTimer);
  const delay = editorEl.value.length > 200000 ? 600 : 250; // large files: debounce harder
  previewTimer = setTimeout(() => {
    const c = document.getElementById("content");
    const ratio = c.scrollTop / Math.max(1, c.scrollHeight - c.clientHeight);
    renderMarkdown(editorEl.value, currentPath).then(() => {
      c.scrollTop = ratio * (c.scrollHeight - c.clientHeight);
    });
  }, delay);
}

editorEl.addEventListener("input", () => {
  setDirty(editorEl.value !== savedContent);
  updateEditorChrome();
  schedulePreview();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    if (dirty) window.api.draftSave(currentPath, editorEl.value).catch(() => {});
  }, 3000);
});
editorEl.addEventListener("scroll", () => {
  syncGutter();
  if (!editing || syncingScroll) return;
  const ratio = editorEl.scrollTop / Math.max(1, editorEl.scrollHeight - editorEl.clientHeight);
  const c = document.getElementById("content");
  syncingScroll = true;
  c.scrollTop = ratio * (c.scrollHeight - c.clientHeight);
  syncingScroll = false;
});
["keyup", "click", "select"].forEach((ev) => editorEl.addEventListener(ev, updateEditorChrome));

// Tab indent, auto-pair brackets/quotes, formatting shortcuts
const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
editorEl.addEventListener("keydown", (e) => {
  const start = editorEl.selectionStart, end = editorEl.selectionEnd;
  const value = editorEl.value;
  const replaceSelection = (text, selStart, selEnd) => {
    editorEl.setRangeText(text, start, end, "end");
    if (selStart !== undefined) editorEl.setSelectionRange(selStart, selEnd);
    editorEl.dispatchEvent(new Event("input"));
  };
  if (e.key === "Tab") {
    e.preventDefault();
    if (e.shiftKey) {
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const seg = value.slice(lineStart, end);
      const out = seg.replace(/^ {1,2}/gm, "");
      editorEl.setRangeText(out, lineStart, end, "end");
      editorEl.dispatchEvent(new Event("input"));
    } else if (start !== end && value.slice(start, end).includes("\n")) {
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const seg = value.slice(lineStart, end);
      editorEl.setRangeText(seg.replace(/^/gm, "  "), lineStart, end, "end");
      editorEl.dispatchEvent(new Event("input"));
    } else {
      replaceSelection("  ");
    }
    return;
  }
  if (PAIRS[e.key] && !e.ctrlKey && !e.metaKey) {
    const selected = value.slice(start, end);
    if (selected) {
      e.preventDefault();
      replaceSelection(e.key + selected + PAIRS[e.key], start + 1, end + 1);
      return;
    }
    if (e.key === '"' || e.key === "'" || e.key === "`") {
      if (value[start] === e.key) { e.preventDefault(); editorEl.setSelectionRange(start + 1, start + 1); return; }
    }
    e.preventDefault();
    replaceSelection(e.key + PAIRS[e.key], start + 1, start + 1);
    return;
  }
  if ((e.key === ")" || e.key === "]" || e.key === "}") && value[start] === e.key && start === end) {
    e.preventDefault();
    editorEl.setSelectionRange(start + 1, start + 1);
    return;
  }
  if (e.key === "Backspace" && start === end && start > 0 &&
      PAIRS[value[start - 1]] === value[start]) {
    e.preventDefault();
    editorEl.setRangeText("", start - 1, start + 1, "end");
    editorEl.dispatchEvent(new Event("input"));
  }
});

// Paste / drop images into editor -> assets/ + relative path
async function insertImageBlob(blob, name) {
  if (!currentPath) {
    await showModal("先保存文档", "图片要存到文档同目录的 assets/ 里，请先保存文档。", [
      { label: "知道了", value: true, primary: true }]);
    return;
  }
  const buf = await blob.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  const rel = await window.api.saveImageAsset(currentPath, name || `paste-${Date.now()}.png`, btoa(binary));
  insertAtCursor(`![](${rel})`);
}
editorEl.addEventListener("paste", (e) => {
  const item = [...(e.clipboardData.items || [])].find((i) => i.type.startsWith("image/"));
  if (item) {
    e.preventDefault();
    insertImageBlob(item.getAsFile(), `paste-${Date.now()}.png`);
  }
});
editorEl.addEventListener("drop", (e) => {
  const file = [...(e.dataTransfer.files || [])].find((f) => f.type.startsWith("image/"));
  if (file) {
    e.preventDefault();
    e.stopPropagation();
    insertImageBlob(file, file.name);
  }
});

function insertAtCursor(text) {
  const start = editorEl.selectionStart;
  editorEl.setRangeText(text, start, editorEl.selectionEnd, "end");
  editorEl.focus();
  editorEl.dispatchEvent(new Event("input"));
}
function wrapSelection(before, after) {
  const start = editorEl.selectionStart, end = editorEl.selectionEnd;
  const selected = editorEl.value.slice(start, end) || "文字";
  editorEl.setRangeText(before + selected + after, start, end, "end");
  editorEl.setSelectionRange(start + before.length, start + before.length + selected.length);
  editorEl.focus();
  editorEl.dispatchEvent(new Event("input"));
}
function prefixLines(prefix) {
  const start = editorEl.selectionStart, end = editorEl.selectionEnd;
  const lineStart = editorEl.value.lastIndexOf("\n", start - 1) + 1;
  const seg = editorEl.value.slice(lineStart, end);
  const stripped = seg.replace(/^#{1,6}\s+|^>\s?|^- \[.\]\s+/gm, "");
  editorEl.setRangeText(stripped.split("\n").map((l) => prefix + l).join("\n"), lineStart, end, "end");
  editorEl.focus();
  editorEl.dispatchEvent(new Event("input"));
}

const TOOLS = {
  bold: () => wrapSelection("**", "**"),
  italic: () => wrapSelection("*", "*"),
  strike: () => wrapSelection("~~", "~~"),
  h1: () => prefixLines("# "),
  h2: () => prefixLines("## "),
  h3: () => prefixLines("### "),
  quote: () => prefixLines("> "),
  task: () => prefixLines("- [ ] "),
  code: () => {
    const selected = editorEl.value.slice(editorEl.selectionStart, editorEl.selectionEnd);
    insertAtCursor("\n```\n" + (selected || "代码") + "\n```\n");
  },
  link: () => wrapSelection("[", "](https://)"),
  hr: () => insertAtCursor("\n\n---\n\n"),
  table: async () => {
    const choice = await showModal("插入表格", "选择行列：", [
      { label: "3 列 × 3 行", value: [3, 3], primary: true },
      { label: "2 列 × 3 行", value: [2, 3] },
      { label: "4 列 × 4 行", value: [4, 4] },
      { label: "取消", value: null },
    ]);
    if (!choice) return;
    const [cols, rows] = choice;
    const head = "| " + Array.from({ length: cols }, (_, i) => `列${i + 1}`).join(" | ") + " |";
    const sep = "|" + " --- |".repeat(cols);
    const body = Array.from({ length: rows }, () => "|" + "  |".repeat(cols)).join("\n");
    insertAtCursor(`\n${head}\n${sep}\n${body}\n`);
  },
  image: async () => {
    const picked = await window.api.pickImage().catch(() => null);
    if (!picked) return;
    if (currentPath) {
      const rel = await window.api.relativePath(currentPath, picked);
      insertAtCursor(`![](${rel})`);
    } else {
      insertAtCursor(`![](${picked.replace(/\\/g, "/")})`);
    }
  },
  replace: () => showReplace(),
  "export-html": () => exportHtml(),
  "export-pdf": () => exportPdf(),
};
editToolbar.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-tool]");
  if (btn && TOOLS[btn.dataset.tool]) TOOLS[btn.dataset.tool]();
});

// Find & replace in editor
const replaceBar = document.getElementById("replace-bar");
function showReplace() {
  if (!editing) setEditing(true);
  replaceBar.hidden = false;
  const sel = editorEl.value.slice(editorEl.selectionStart, editorEl.selectionEnd);
  if (sel) document.getElementById("replace-find").value = sel;
  document.getElementById("replace-find").focus();
  updateReplaceCount();
}
function updateReplaceCount() {
  const q = document.getElementById("replace-find").value;
  const n = q ? editorEl.value.split(q).length - 1 : 0;
  document.getElementById("replace-count").textContent = q ? `${n} 处` : "";
}
document.getElementById("replace-find").addEventListener("input", updateReplaceCount);
document.getElementById("replace-close").addEventListener("click", () => { replaceBar.hidden = true; });
document.getElementById("replace-one").addEventListener("click", () => {
  const q = document.getElementById("replace-find").value;
  const r = document.getElementById("replace-with").value;
  if (!q) return;
  const idx = editorEl.value.indexOf(q, editorEl.selectionEnd);
  const at = idx >= 0 ? idx : editorEl.value.indexOf(q);
  if (at < 0) return;
  editorEl.setRangeText(r, at, at + q.length, "end");
  editorEl.focus();
  editorEl.dispatchEvent(new Event("input"));
  updateReplaceCount();
});
document.getElementById("replace-all").addEventListener("click", () => {
  const q = document.getElementById("replace-find").value;
  const r = document.getElementById("replace-with").value;
  if (!q) return;
  const count = editorEl.value.split(q).length - 1;
  editorEl.value = editorEl.value.split(q).join(r);
  editorEl.dispatchEvent(new Event("input"));
  document.getElementById("replace-count").textContent = `已替换 ${count} 处`;
});

// ---------- Save / new doc / export ----------
async function saveCurrent() {
  if (!currentPath) return saveAs();
  lastSavedAt = Date.now(); window.__mdLastSavedAt = lastSavedAt;
  await window.api.saveFile(currentPath, editorEl.value);
  savedContent = editorEl.value;
  setDirty(false);
  await window.api.draftClear(currentPath).catch(() => {});
  refreshRecent();
  refreshDirTree(dirName(currentPath));
  return true;
}
async function saveAs() {
  const picked = await window.api.saveDialog(currentPath ? baseName(currentPath) : "未命名.md").catch(() => null);
  if (!picked) return false;
  lastSavedAt = Date.now(); window.__mdLastSavedAt = lastSavedAt;
  await window.api.saveFile(picked, editorEl.value);
  currentPath = picked;
  savedContent = editorEl.value;
  setDirty(false);
  document.getElementById("content-title").textContent = baseName(picked);
  document.getElementById("content-path").textContent = picked;
  document.title = `${baseName(picked)} - MD 查看器`;
  await window.api.addRecent(picked).catch(() => {});
  await window.api.draftClear(picked).catch(() => {});
  window.api.watchFile(picked).catch(() => {});
  refreshRecent();
  refreshDirTree(dirName(picked));
  schedulePreview();
  return true;
}
async function newDoc() {
  if (!(await confirmDiscardIfDirty())) return;
  currentPath = null;
  savedContent = "";
  editorEl.value = "# 未命名\n\n";
  document.getElementById("content-title").textContent = "未命名.md";
  document.getElementById("content-path").textContent = "（未保存，Ctrl+S 保存）";
  document.title = "未命名.md - MD 查看器";
  window.api.watchFile(null).catch(() => {});
  setEditing(true);
  setDirty(true);
  schedulePreview();
  updateEditorChrome();
}
document.getElementById("btn-new-doc").addEventListener("click", newDoc);

async function exportHtml() {
  const content = document.getElementById("md-viewer-content");
  if (!content) return;
  let css = "";
  for (const sheet of document.styleSheets) {
    try { css += [...sheet.cssRules].map((r) => r.cssText).join("\n"); } catch { /* cross-origin */ }
  }
  const name = (currentPath ? baseName(currentPath).replace(/\.(md|markdown|txt)$/i, "") : "export") + ".html";
  const html = `<!DOCTYPE html><html lang="zh-CN" data-theme="${viewSettings.preset}"><head><meta charset="UTF-8">` +
    `<title>${name}</title><style>${css}\nbody{overflow:auto}#content{overflow:visible}</style></head>` +
    `<body><div id="content"><div id="md-viewer-content">${content.innerHTML}</div></div></body></html>`;
  const saved = await window.api.exportHtml(html, name).catch(() => null);
  if (saved) showNotice(`已导出 HTML：${saved}`);
}
async function exportPdf() {
  const name = (currentPath ? baseName(currentPath).replace(/\.(md|markdown|txt)$/i, "") : "export") + ".pdf";
  const saved = await window.api.exportPdf(name).catch(() => null);
  if (saved) showNotice(`已导出 PDF：${saved}`);
}
function showNotice(text, actions = []) {
  const bar = document.getElementById("notice-bar");
  bar.innerHTML = "";
  const span = document.createElement("span");
  span.textContent = text;
  bar.appendChild(span);
  actions.forEach(({ label, fn }) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.addEventListener("click", () => { bar.hidden = true; fn(); });
    bar.appendChild(b);
  });
  const close = document.createElement("button");
  close.textContent = "✕";
  close.addEventListener("click", () => { bar.hidden = true; });
  bar.appendChild(close);
  bar.hidden = false;
}

// External change while dirty: don't clobber the editor.
const _onFileChangedNote = () => {};
window.api.onFileChanged(async (filePath) => {
  if (!currentPath || filePath !== currentPath) return;
  if (Date.now() - lastSavedAt < 1500) return; // our own save
  if (dirty) {
    showNotice("文件在外部被修改，你有未保存的编辑。", [
      { label: "重新加载（丢弃编辑）", fn: async () => { setDirty(false); await _openFile(currentPath);
          const r = await window.api.readFile(currentPath); savedContent = r.content; editorEl.value = r.content; } },
      { label: "保留我的编辑", fn: () => {} },
    ]);
  }
});

// ---------- Open folder + expandable tree ----------
document.getElementById("btn-open-folder").addEventListener("click", async () => {
  const dir = await window.api.openFolderDialog().catch(() => null);
  if (dir) refreshDirTree(dir);
});
const expandedDirs = new Set();
const _refreshDirTree = refreshDirTree;
refreshDirTree = async function (dirPath) {
  const container = document.getElementById("file-tree");
  container.innerHTML = "";
  if (!dirPath) {
    container.innerHTML = '<div class="tree-hint">打开一个文件或文件夹后，这里显示目录</div>';
    return;
  }
  await renderTreeLevel(container, dirPath, 0, true);
};
async function renderTreeLevel(container, dirPath, depth, isRoot) {
  const { parent, entries } = await window.api.readDir(dirPath).catch(() => ({ parent: null, entries: [] }));
  const addItem = (label, icon, onClick, cls) => {
    const div = document.createElement("div");
    div.className = "tree-item" + (cls ? " " + cls : "");
    div.style.paddingLeft = (7 + depth * 14) + "px";
    div.innerHTML = `<span class="tree-icon">${icon}</span>`;
    const labelEl = document.createElement("span");
    labelEl.textContent = label;
    labelEl.style.overflow = "hidden";
    labelEl.style.textOverflow = "ellipsis";
    div.appendChild(labelEl);
    if (onClick) div.addEventListener("click", onClick);
    container.appendChild(div);
    return div;
  };
  if (isRoot && parent) addItem("..（上级目录）", "⬆️", () => refreshDirTree(parent), "dir");
  if (isRoot && !entries.length) {
    container.insertAdjacentHTML("beforeend", '<div class="tree-hint">此目录没有 .md 文件</div>');
  }
  for (const e of entries) {
    if (e.isDir) {
      const open = expandedDirs.has(e.path);
      addItem(e.name, open ? "📂" : "📁", async () => {
        if (expandedDirs.has(e.path)) expandedDirs.delete(e.path);
        else expandedDirs.add(e.path);
        refreshDirTree(currentTreeRoot || dirPath);
      }, "dir");
      if (open) await renderTreeLevel(container, e.path, depth + 1, false);
    } else {
      const item = addItem(e.name, "📄", () => openFile(e.path));
      if (e.path === currentPath) item.classList.add("active");
    }
  }
  if (isRoot) currentTreeRoot = dirPath;
}
let currentTreeRoot = null;

// ---------- Focus mode ----------
function toggleFocus() {
  document.body.classList.toggle("focus-mode");
}
document.getElementById("btn-focus").addEventListener("click", toggleFocus);

// ---------- Mermaid + KaTeX + copy buttons (wrap render) ----------
const _renderMarkdown = renderMarkdown;
renderMarkdown = async function (raw, filePath) {
  // Extract mermaid fences and math before marked, restore after sanitize.
  const mermaids = [];
  let text = String(raw).replace(/```mermaid\s*\n([\s\S]*?)```/g, (_m, code) => {
    mermaids.push(code);
    return `\n\n<div class="mermaid-slot" data-i="${mermaids.length - 1}"></div>\n\n`;
  });
  const maths = [];
  const stashMath = (tex, display) => {
    maths.push({ tex, display });
    return `<span class="math-slot" data-i="${maths.length - 1}"></span>`;
  };
  // Split out fenced code so $ inside code is untouched.
  text = text.split(/(```[\s\S]*?```)/g).map((seg) => {
    if (seg.startsWith("```")) return seg;
    return seg
      .replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex) => stashMath(tex.trim(), true))
      .replace(/\$([^$\n]+?)\$/g, (_m, tex) => stashMath(tex.trim(), false));
  }).join("");

  await _renderMarkdown(text, filePath);

  const root = document.getElementById("md-viewer-content");
  if (!root) return;
  // Math
  if (typeof katex !== "undefined") {
    root.querySelectorAll(".math-slot").forEach((el) => {
      const item = maths[Number(el.dataset.i)];
      if (!item) return;
      try {
        el.innerHTML = katex.renderToString(item.tex, { displayMode: item.display, throwOnError: false });
      } catch { el.textContent = item.tex; }
    });
  }
  // Mermaid
  const slots = root.querySelectorAll(".mermaid-slot");
  if (slots.length && typeof mermaid !== "undefined") {
    try {
      mermaid.initialize({
        startOnLoad: false,
        theme: viewSettings.preset === "dark" ? "dark" : "default",
        securityLevel: "strict",
      });
      for (const el of slots) {
        const code = mermaids[Number(el.dataset.i)];
        try {
          const { svg } = await mermaid.render("mmd-" + Math.random().toString(36).slice(2, 9), code);
          el.className = "mermaid-box";
          el.innerHTML = svg;
        } catch {
          el.className = "mermaid-box";
          el.textContent = "Mermaid 图表渲染失败，请检查语法。";
        }
      }
    } catch { /* leave slots */ }
  }
  // Code copy buttons
  root.querySelectorAll("pre").forEach((pre) => {
    if (pre.querySelector(".code-copy")) return;
    const btn = document.createElement("button");
    btn.className = "code-copy";
    btn.textContent = "复制";
    btn.addEventListener("click", async () => {
      const code = pre.querySelector("code");
      try { await navigator.clipboard.writeText(code ? code.textContent : pre.textContent); } catch { /* ignore */ }
      btn.textContent = "已复制";
      setTimeout(() => { btn.textContent = "复制"; }, 1200);
    });
    pre.appendChild(btn);
  });
  // Heading anchor copy
  root.querySelectorAll("h1, h2, h3").forEach((h) => {
    if (!h.id || h.querySelector(".heading-anchor")) return;
    const a = document.createElement("a");
    a.className = "heading-anchor";
    a.textContent = "#";
    a.title = "复制标题链接";
    a.addEventListener("click", async (e) => {
      e.preventDefault();
      try { await navigator.clipboard.writeText("#" + h.id); } catch { /* ignore */ }
      showNotice("已复制标题链接 #" + h.id);
    });
    h.appendChild(a);
  });
};

// DOMPurify must allow our slots: patch sanitize defaults via hook.
if (typeof DOMPurify !== "undefined" && DOMPurify.addHook) {
  DOMPurify.addHook("uponSanitizeAttribute", (_node, data) => {
    if (data.attrName === "data-i") data.forceKeepAttr = true;
  });
}

// ---------- Global shortcuts ----------
document.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if (mod && key === "s") { e.preventDefault(); e.shiftKey ? saveAs() : saveCurrent(); }
  else if (mod && key === "n" && !e.shiftKey) { e.preventDefault(); newDoc(); }
  else if (mod && key === "e") { e.preventDefault(); setEditing(!editing); }
  else if (mod && key === "h") { e.preventDefault(); showReplace(); }
  else if (mod && key === ",") { e.preventDefault(); settingsPanel.hidden = !settingsPanel.hidden; }
  else if (mod && key === "b" && editing) { e.preventDefault(); TOOLS.bold(); }
  else if (mod && key === "i" && editing) { e.preventDefault(); TOOLS.italic(); }
  else if (mod && key === "k" && editing) { e.preventDefault(); TOOLS.link(); }
  else if (e.key === "F9") { e.preventDefault(); toggleFocus(); }
  else if (e.key === "?" && !typing) { e.preventDefault(); showHelp(); }
  else if (e.key === "Escape") { settingsPanel.hidden = true; replaceBar.hidden = true; }
});

window.api.onMenuAction((action) => {
  if (action === "new-doc") newDoc();
  else if (action === "save") saveCurrent();
  else if (action === "save-as") saveAs();
  else if (action === "export-html") exportHtml();
  else if (action === "export-pdf") exportPdf();
});

// ---------- Init view settings ----------
(async () => {
  const settings = await window.api.getSettings().catch(() => null);
  if (settings) {
    if (settings.view) viewSettings = { ...VIEW_DEFAULTS, ...settings.view };
    else if (settings.theme) viewSettings.preset = settings.theme;
  }
  applyViewSettings(false);
  markMissingRecent();
})();
