// ---------- v1.2: editor, settings, export, focus, mermaid/katex ----------
const editorPane = document.getElementById("editor-pane");
// CodeMirror 6 editor behind a textarea-like adapter so existing tools keep working.
const _edHandlers = { input: [], paste: [], drop: [], scroll: [] };
let _cm = null;
function _cmInit() {
  if (_cm) return _cm;
  _cm = window.CMEditor.create(document.getElementById("editor-cm"), {
    doc: "",
    theme: (typeof viewSettings !== "undefined" && viewSettings.preset) || "dark",
    onChange: () => _edHandlers.input.forEach((f) => f()),
    onCursor: () => { if (typeof updateEditorChrome === "function") updateEditorChrome(); },
    onScroll: () => _edHandlers.scroll.forEach((f) => f()),
    onPaste: (e) => { _edHandlers.paste.forEach((f) => f(e)); return e.defaultPrevented; },
    onDrop: (e) => { _edHandlers.drop.forEach((f) => f(e)); return e.defaultPrevented; },
  });
  return _cm;
}
const editorEl = {
  get value() { return _cmInit().getValue(); },
  set value(v) { _cmInit().setValue(v); },
  get selectionStart() { return _cmInit().getSelection().start; },
  get selectionEnd() { return _cmInit().getSelection().end; },
  setRangeText(text, start, end) { _cmInit().replaceRange(text, start, end); },
  setSelectionRange(a, b) { _cmInit().setSelection(a, b); },
  focus() { _cmInit().focus(); },
  get scrollTop() { return _cmInit().scrollDOM.scrollTop; },
  set scrollTop(v) { _cmInit().scrollDOM.scrollTop = v; },
  get scrollHeight() { return _cmInit().scrollDOM.scrollHeight; },
  get clientHeight() { return _cmInit().scrollDOM.clientHeight; },
  addEventListener(ev, fn) { if (_edHandlers[ev]) _edHandlers[ev].push(fn); },
  dispatchEvent() { _edHandlers.input.forEach((f) => f()); return true; },
};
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
const VIEW_DEFAULTS = { preset: "dark", font: "system", fontSize: 16, lineHeight: 1.8, width: 820, tocOpen: true, splitRatio: 0.5, scrollSync: true };
let viewSettings = { ...VIEW_DEFAULTS };

function applyViewSettings(persist = true) {
  const root = document.documentElement;
  root.dataset.theme = viewSettings.preset;
  root.style.setProperty("--reader-font-size", viewSettings.fontSize + "px");
  root.style.setProperty("--reader-line-height", viewSettings.lineHeight);
  root.style.setProperty("--reader-width", viewSettings.width + "px");
  root.style.setProperty("--reader-font", FONT_STACKS[viewSettings.font] || FONT_STACKS.system);
  if (!(viewSettings.splitRatio >= 0.15 && viewSettings.splitRatio <= 0.85)) viewSettings.splitRatio = 0.5;
  root.style.setProperty("--split-ratio", viewSettings.splitRatio);
  if (typeof updateScrollLockBtn === "function") updateScrollLockBtn();
  document.getElementById("btn-theme").textContent = viewSettings.preset === "dark" ? "☀️" : "🌙";
  if (_cm) _cm.setTheme(viewSettings.preset);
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
const settingsBackdrop = document.getElementById("settings-backdrop");
let settingsCloseTimer = null;
function openSettings() {
  clearTimeout(settingsCloseTimer);
  settingsPanel.hidden = false;
  settingsBackdrop.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    settingsPanel.classList.add("open");
    settingsBackdrop.classList.add("open");
  }));
}
function closeSettings() {
  if (settingsPanel.hidden) return;
  settingsPanel.classList.remove("open");
  settingsBackdrop.classList.remove("open");
  clearTimeout(settingsCloseTimer);
  settingsCloseTimer = setTimeout(() => {
    if (!settingsPanel.classList.contains("open")) {
      settingsPanel.hidden = true;
      settingsBackdrop.hidden = true;
    }
  }, 230);
}
function toggleSettings() {
  if (settingsPanel.hidden || !settingsPanel.classList.contains("open")) openSettings();
  else closeSettings();
}
window.__openSettings = openSettings;
window.__closeSettings = closeSettings;
document.getElementById("btn-settings").addEventListener("click", toggleSettings);
document.getElementById("settings-close").addEventListener("click", closeSettings);
settingsBackdrop.addEventListener("click", closeSettings);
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
      b.addEventListener("click", () => {
        mask.classList.remove("open");
        setTimeout(() => { if (!mask.classList.contains("open")) mask.hidden = true; }, 190);
        resolve(value);
      });
      box.appendChild(b);
    });
    mask.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => mask.classList.add("open")));
  });
}

const SHORTCUTS = [
  ["Ctrl+O", "scOpen"], ["Ctrl+N", "scNew"], ["Ctrl+Shift+N", "scNewWindow"],
  ["Ctrl+S", "scSave"], ["Ctrl+Shift+S", "scSaveAs"], ["Ctrl+E", "scEdit"],
  ["Ctrl+F", "scFind"], ["Ctrl+H", "scReplace"],
  ["Ctrl+B / Ctrl+I", "scBoldItalic"], ["Ctrl+K", "scLink"],
  ["Tab / Shift+Tab", "scTab"], ["Ctrl+W", "scCloseTab"], ["Ctrl+Tab", "scSwitchTab"],
  ["Ctrl+,", "scSettings"], ["F9", "scFocus"], ["?", "scHelp"], ["Esc", "scEsc"],
];
function showHelp() {
  const rows = SHORTCUTS.map(([k, d]) => `<tr><td>${k}</td><td>${t(d)}</td></tr>`).join("");
  showModal(t("shortcuts"), `<table>${rows}</table>`, [{ label: t("gotIt"), value: true, primary: true }]);
}
document.getElementById("btn-help").addEventListener("click", showHelp);


// ---------- Custom titlebar (v1.3.4): filename sync + window controls ----------
(function () {
  const winTitle = document.getElementById("window-title");
  const contentTitle = document.getElementById("content-title");
  function syncWindowTitle() {
    if (!winTitle || !contentTitle) return;
    winTitle.textContent = contentTitle.textContent || t("appName");
    winTitle.classList.toggle("dirty", contentTitle.classList.contains("dirty"));
  }
  if (contentTitle) {
    new MutationObserver(syncWindowTitle).observe(contentTitle,
      { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }
  syncWindowTitle();
  window.__syncWindowTitle = syncWindowTitle;

  const maxBtn = document.getElementById("btn-win-max");
  function applyWindowState(state) {
    if (!state) return;
    document.body.classList.toggle("window-maximized", !!state.maximized);
    if (maxBtn) {
      maxBtn.textContent = state.maximized ? "❐" : "▢";
      const key = state.maximized ? "winRestore" : "winMaximize";
      maxBtn.title = t(key);
      maxBtn.setAttribute("aria-label", t(key));
      maxBtn.setAttribute("data-i18n-title", key);
    }
  }
  if (window.api.onWindowState) window.api.onWindowState(applyWindowState);
  const control = (action) => {
    if (window.api.windowControl) window.api.windowControl(action).then(applyWindowState).catch(() => {});
  };
  document.getElementById("btn-win-min").addEventListener("click", () => control("minimize"));
  maxBtn.addEventListener("click", () => control("toggle-maximize"));
  document.getElementById("btn-win-close").addEventListener("click", () => control("close"));
  // Double-click on the drag area toggles maximize (buttons/tabs excluded).
  document.getElementById("titlebar").addEventListener("dblclick", (e) => {
    if (e.target.closest("button, .tab")) return;
    control("toggle-maximize");
  });
})();

// ---------- Dirty state ----------
function setDirty(value) {
  dirty = value;
  window.__mdDirty = value;
  window.api.setDirty(value).catch(() => {});
  document.getElementById("status-dirty").textContent = value ? t("unsaved") : "";
  const titleEl = document.getElementById("content-title");
  const base = titleEl.textContent.replace(/^● /, "");
  titleEl.textContent = (value ? "● " : "") + base;
  document.getElementById("btn-save").hidden = !editing && !value;
  document.getElementById("btn-save").classList.toggle("dirty", value);
  titleEl.classList.toggle("dirty", value);
  if (window.__tabSync) window.__tabSync();
}

async function confirmDiscardIfDirty() {
  if (!dirty) return true;
  const choice = await showModal(t("dirtyTitle"), t("dirtyBody"), [
    { label: t("saveBtn"), value: "save", primary: true },
    { label: t("discard"), value: "discard" },
    { label: t("cancel"), value: "cancel" },
  ]);
  if (choice === "cancel") return false;
  if (choice === "save") return saveCurrent();
  await window.api.draftClear(currentPath).catch(() => {});
  setDirty(false);
  return true;
}

window.api.onConfirmClose(async () => {
  if (await confirmCloseAllTabs()) window.api.forceClose();
});

// ---------- Open file wrapper: dirty guard, editor sync, scroll restore, draft ----------
const _openFile = openFile;
openFile = async function (filePath) {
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
    const restore = await showModal(t("draftTitle"), t("draftBody", { time: new Date(draft.time).toLocaleString() }), [
        { label: t("restoreDraft"), value: true, primary: true },
        { label: t("dropDraft"), value: false },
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
      li.title = p + t("missingFile");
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

// Scroll position memory + editor/preview scroll sync.
// Anchor-mapped (headings pair source lines with preview offsets, linear
// interpolation between anchors). Anti-flicker design (v1.3.3):
//  - One leader side at a time. Real user input (wheel / pointer / touch /
//    keys) claims leadership; the other side's scroll events are treated as
//    echoes and never drive back, so the two panes cannot ping-pong.
//  - Programmatic sets are tagged with target value + timestamp; echoes are
//    recognised by value tolerance OR by arriving inside the time window.
//  - Updates are coalesced into one rAF that always reads the leader's
//    latest position; anchors are cached and only rebuilt after content /
//    layout changes, never mid-scroll (scrollHeight wobble used to jump).
let scrollSaveTimer = null;
let _syncRaf = 0, _leader = null, _leaderUntil = 0;
const _prog = { content: { v: -1, t: 0 }, editor: { v: -1, t: 0 } };
let _anchors = null;
function buildScrollAnchors() {
  if (_anchors) return _anchors;
  const c = document.getElementById("content");
  const src = editorEl.value || "";
  const lines = src.split("\n");
  const headLines = [];
  let inFence = false;
  lines.forEach((ln, idx) => {
    if (/^```/.test(ln)) inFence = !inFence;
    else if (!inFence && /^#{1,3}\s/.test(ln)) headLines.push(idx);
  });
  const heads = c.querySelectorAll("#md-viewer-content h1, #md-viewer-content h2, #md-viewer-content h3");
  const lineH = editorEl.scrollHeight / Math.max(1, lines.length);
  const pts = [{ e: 0, p: 0 }];
  const n = Math.min(headLines.length, heads.length);
  for (let i = 0; i < n; i++) {
    pts.push({ e: headLines[i] * lineH, p: Math.max(0, heads[i].offsetTop - 12) });
  }
  pts.push({ e: Math.max(0, editorEl.scrollHeight - editorEl.clientHeight),
             p: Math.max(0, c.scrollHeight - c.clientHeight) });
  pts.sort((x, y) => x.e - y.e);
  // Enforce monotonicity in both axes: a non-monotonic anchor (late image /
  // mermaid layout) would map forward scroll to a backward jump = flicker.
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].e < pts[i - 1].e) pts[i].e = pts[i - 1].e;
    if (pts[i].p < pts[i - 1].p) pts[i].p = pts[i - 1].p;
  }
  _anchors = pts;
  return pts;
}
function mapScroll(pts, v, from, to) {
  if (v <= pts[0][from]) return pts[0][to];
  for (let i = 1; i < pts.length; i++) {
    if (v <= pts[i][from]) {
      const a = pts[i - 1], b = pts[i];
      const span = b[from] - a[from];
      if (span <= 0) return b[to];
      return a[to] + (b[to] - a[to]) * ((v - a[from]) / span);
    }
  }
  return pts[pts.length - 1][to];
}
function claimLeader(side) {
  _leader = side;
  _leaderUntil = performance.now() + 250;
}
function isEcho(side, value) {
  const now = performance.now();
  // While the other side leads (user is actively scrolling it), every
  // scroll event here is our own echo — never drive back.
  if (_leader && _leader !== side && now < _leaderUntil) return true;
  const p = _prog[side];
  if (Math.abs(value - p.v) <= 3) return true;
  if (now - p.t < 150) return true; // clamped/rounded landing, still ours
  return false;
}
function syncScrollFrom(source) {
  if (!editing || viewSettings.scrollSync === false) return;
  claimLeader(source);
  if (_syncRaf) return; // coalesce: rAF reads the leader's latest position
  _syncRaf = requestAnimationFrame(() => {
    _syncRaf = 0;
    if (!editing || !_leader) return;
    const c = document.getElementById("content");
    const pts = buildScrollAnchors();
    if (_leader === "editor") {
      const target = mapScroll(pts, editorEl.scrollTop, "e", "p");
      if (Math.abs(c.scrollTop - target) > 2) {
        _prog.content = { v: target, t: performance.now() };
        c.scrollTop = target;
      }
    } else {
      const target = mapScroll(pts, c.scrollTop, "p", "e");
      if (Math.abs(editorEl.scrollTop - target) > 2) {
        _prog.editor = { v: target, t: performance.now() };
        editorEl.scrollTop = target;
      }
    }
    _leaderUntil = performance.now() + 250;
  });
}
// Real user input claims leadership immediately, even mid-echo-window:
// grabbing the other scrollbar / wheeling over it must win instantly.
for (const [id, side] of [["content", "content"], ["editor-pane", "editor"]]) {
  const el = document.getElementById(id);
  for (const ev of ["wheel", "pointerdown", "touchstart"]) {
    el.addEventListener(ev, () => { if (editing) claimLeader(side); }, { passive: true, capture: true });
  }
}
window.addEventListener("resize", () => { _anchors = null; if (_cm) _cm.view.requestMeasure(); });
document.getElementById("content").addEventListener("scroll", (e) => {
  if (!currentPath) return;
  clearTimeout(scrollSaveTimer);
  const top = e.target.scrollTop;
  scrollSaveTimer = setTimeout(() => window.api.setScroll(currentPath, top).catch(() => {}), 500);
  _lastScrollAt = performance.now();
  if (!editing) return;
  if (isEcho("content", top)) return;
  syncScrollFrom("content");
});

// ---------- Editor ----------
function setEditing(on) {
  editing = on;
  document.body.classList.toggle("editing", on);
  editorPane.hidden = !on;
  document.getElementById("split-divider").hidden = !on;
  _anchors = null;
  editToolbar.hidden = !on;
  statusBar.hidden = !on;
  document.getElementById("btn-edit").innerHTML = `<span data-i18n="${on ? "preview" : "edit"}">${t(on ? "preview" : "edit")}</span>`;
  document.getElementById("btn-save").hidden = !on && !dirty;
  if (on) { updateEditorChrome(); editorEl.focus(); if (_cm) requestAnimationFrame(() => _cm.view.requestMeasure()); }
}
document.getElementById("btn-edit").addEventListener("click", () => setEditing(!editing));

// ---------- Split divider: drag to resize editor/preview (v1.3.3) ----------
(function () {
  const divider = document.getElementById("split-divider");
  const work = document.getElementById("work-area");
  let drag = null, raf = 0, pendingRatio = null;
  function clampRatio(r) {
    const w = work.clientWidth - divider.offsetWidth;
    if (w <= 0) return 0.5;
    const minE = Math.min(240, w * 0.35), minP = Math.min(280, w * 0.35);
    return Math.min(1 - minP / w, Math.max(minE / w, r));
  }
  function applyRatio(r, persist) {
    viewSettings.splitRatio = clampRatio(r);
    document.documentElement.style.setProperty("--split-ratio", viewSettings.splitRatio);
    if (persist) window.api.setViewSettings(viewSettings).catch(() => {});
  }
  divider.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, ratio: viewSettings.splitRatio || 0.5, w: work.clientWidth - divider.offsetWidth };
    divider.setPointerCapture(e.pointerId);
    divider.classList.add("dragging");
    document.body.classList.add("split-dragging");
    e.preventDefault();
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    pendingRatio = drag.ratio + (e.clientX - drag.x) / Math.max(1, drag.w);
    if (raf) return; // rAF-coalesce: one layout per frame, no flicker
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (pendingRatio != null) applyRatio(pendingRatio, false);
    });
  });
  function endDrag() {
    if (!drag) return;
    drag = null;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (pendingRatio != null) { applyRatio(pendingRatio, false); pendingRatio = null; }
    divider.classList.remove("dragging");
    document.body.classList.remove("split-dragging");
    _anchors = null; // pane widths changed: heading offsets moved
    if (_cm) _cm.view.requestMeasure();
    window.api.setViewSettings(viewSettings).catch(() => {});
  }
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);
  divider.addEventListener("dblclick", () => { applyRatio(0.5, true); _anchors = null; });
  window.__applySplitRatio = applyRatio; // test hook

})();

// ---------- Scroll-sync lock: locked = panes scroll together (default),
// unlocked = each pane scrolls independently. Persisted in view settings. ----------
function updateScrollLockBtn() {
  const btn = document.getElementById("btn-scroll-lock");
  if (!btn) return;
  const locked = viewSettings.scrollSync !== false;
  btn.textContent = locked ? "🔒" : "🔓";
  btn.classList.toggle("unlocked", !locked);
  btn.title = t(locked ? "syncLockOn" : "syncLockOff");
  btn.setAttribute("data-i18n-title", locked ? "syncLockOn" : "syncLockOff");
}
(function () {
  const btn = document.getElementById("btn-scroll-lock");
  // Clicking the lock must not start a divider drag.
  btn.addEventListener("pointerdown", (e) => e.stopPropagation());
  btn.addEventListener("dblclick", (e) => e.stopPropagation());
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    viewSettings.scrollSync = viewSettings.scrollSync === false ? true : false;
    updateScrollLockBtn();
    window.api.setViewSettings(viewSettings).catch(() => {});
    if (viewSettings.scrollSync) syncScrollFrom("editor"); // re-lock: snap preview to editor
  });
  updateScrollLockBtn();
})();


document.getElementById("btn-save").addEventListener("click", () => saveCurrent());

function updateEditorChrome() {
  const value = editorEl.value;
  const lines = value.split("\n").length;
  const pos = editorEl.selectionStart || 0;
  const before = value.slice(0, pos);
  const line = before.split("\n").length;
  const col = pos - before.lastIndexOf("\n");
  const chars = value.replace(/\s/g, "").length;
  document.getElementById("status-pos").textContent = t("statusPos", { line, col });
  document.getElementById("status-count").textContent = t("statusCount", { lines, chars });
}
function syncGutter() { updateEditorChrome(); }

let _lastScrollAt = 0;
function schedulePreview() {
  clearTimeout(previewTimer);
  const delay = editorEl.value.length > 50000 ? 450 : 250; // large files: debounce harder
  previewTimer = setTimeout(() => {
    // Never re-render mid-scroll/drag: replacing preview DOM under a moving
    // scrollbar is a flicker source. Wait until scrolling settles.
    if (performance.now() - _lastScrollAt < 300) { schedulePreview(); return; }
    const c = document.getElementById("content");
    const ratio = c.scrollTop / Math.max(1, c.scrollHeight - c.clientHeight);
    renderMarkdown(editorEl.value, currentPath).then(() => {
      _anchors = null;
      const target = ratio * (c.scrollHeight - c.clientHeight);
      _prog.content = { v: target, t: performance.now() };
      c.scrollTop = target;
    });
  }, delay);
}

editorEl.addEventListener("input", () => {
  _anchors = null;
  setDirty(editorEl.value !== savedContent);
  updateEditorChrome();
  schedulePreview();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    if (dirty) window.api.draftSave(currentPath, editorEl.value).catch(() => {});
  }, 3000);
});
editorEl.addEventListener("scroll", () => {
  _lastScrollAt = performance.now();
  syncGutter();
  if (!editing) return;
  if (isEcho("editor", editorEl.scrollTop)) return;
  syncScrollFrom("editor");
});


// Tab indent / bracket auto-pair / matching: CodeMirror basicSetup.

// Paste / drop images into editor -> assets/ + relative path
async function insertImageBlob(blob, name) {
  if (!currentPath) {
    await showModal(t("saveFirstTitle"), t("saveFirstBody"), [
      { label: t("gotIt"), value: true, primary: true }]);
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
  const selected = editorEl.value.slice(start, end) || t("textSample");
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
    insertAtCursor("\n```\n" + (selected || t("codeSample")) + "\n```\n");
  },
  link: () => wrapSelection("[", "](https://)"),
  hr: () => insertAtCursor("\n\n---\n\n"),
  table: async () => {
    const choice = await showModal(t("tableTitle"), t("tablePick"), [
      { label: t("table33"), value: [3, 3], primary: true },
      { label: t("table23"), value: [2, 3] },
      { label: t("table44"), value: [4, 4] },
      { label: t("cancel"), value: null },
    ]);
    if (!choice) return;
    const [cols, rows] = choice;
    const head = "| " + Array.from({ length: cols }, (_, i) => t("colN", { n: i + 1 })).join(" | ") + " |";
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
  document.getElementById("replace-count").textContent = q ? t("matches", { n }) : "";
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
  document.getElementById("replace-count").textContent = t("replacedN", { n: count });
});

// ---------- Save / new doc / export ----------
async function saveCurrent() {
  if (!currentPath) return saveAs();
  lastSavedAt = Date.now(); window.__mdLastSavedAt = lastSavedAt;
  await window.api.saveFile(currentPath, editorEl.value);
  savedContent = editorEl.value;
  setDirty(false);
  await window.api.draftClear(currentPath).catch(() => {});
  showNotice(t("savedOk"));
  setTimeout(() => { document.getElementById("notice-bar").hidden = true; }, 1600);
  refreshRecent();
  refreshDirTree(dirName(currentPath));
  return true;
}
async function saveAs() {
  const picked = await window.api.saveDialog(currentPath ? baseName(currentPath) : t("untitledFile")).catch(() => null);
  if (!picked) return false;
  lastSavedAt = Date.now(); window.__mdLastSavedAt = lastSavedAt;
  await window.api.saveFile(picked, editorEl.value);
  currentPath = picked;
  savedContent = editorEl.value;
  setDirty(false);
  document.getElementById("content-title").textContent = baseName(picked);
  document.getElementById("content-path").textContent = picked;
  document.title = `${baseName(picked)} - ${t("appName")}`;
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
  editorEl.value = t("untitledSeed");
  document.getElementById("content-title").textContent = t("untitledFile");
  document.getElementById("content-path").textContent = t("untitledPath");
  document.title = `${t("untitledFile")} - ${t("appName")}`;
  window.api.watchFile(null).catch(() => {});
  setEditing(true);
  setDirty(true);
  schedulePreview();
  updateEditorChrome();
}
document.getElementById("btn-new-doc").addEventListener("click", () => newDoc());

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
  if (saved) showNotice(t("exportedHtml", { path: saved }));
}
async function exportPdf() {
  const name = (currentPath ? baseName(currentPath).replace(/\.(md|markdown|txt)$/i, "") : "export") + ".pdf";
  const saved = await window.api.exportPdf(name).catch(() => null);
  if (saved) showNotice(t("exportedPdf", { path: saved }));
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
    showNotice(t("externalChanged"), [
      { label: t("reloadDiscard"), fn: async () => { setDirty(false); await _openFile(currentPath);
          const r = await window.api.readFile(currentPath); savedContent = r.content; editorEl.value = r.content; } },
      { label: t("keepMine"), fn: () => {} },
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
    container.innerHTML = `<div class="tree-hint">${t("treeHintAny")}</div>`;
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
  if (isRoot && parent) addItem(t("parentDir"), "⬆️", () => refreshDirTree(parent), "dir");
  if (isRoot && !entries.length) {
    container.insertAdjacentHTML("beforeend", `<div class="tree-hint">${t("noMdHere")}</div>`);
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


// ---------- TOC panel: collapsible, remembered, overlay on narrow ----------
function updateTocVisibility() {
  const has = (window.__tocCount || 0) > 0;
  document.body.classList.toggle("toc-empty", !has);
  document.body.classList.toggle("toc-closed", !viewSettings.tocOpen);
  const btn = document.getElementById("btn-toc");
  if (btn) btn.style.opacity = has ? "" : ".35";
}
function setTocOpen(open, persist = true) {
  viewSettings.tocOpen = !!open;
  updateTocVisibility();
  if (persist) window.api.setViewSettings(viewSettings).catch(() => {});
}
document.getElementById("btn-toc").addEventListener("click", () => setTocOpen(!viewSettings.tocOpen));
document.getElementById("btn-toc-close").addEventListener("click", () => setTocOpen(false));
if (window.innerWidth < 900 && viewSettings.tocOpen) viewSettings.tocOpen = false;
updateTocVisibility();

// ---------- Focus mode ----------
function toggleFocus() {
  document.body.classList.toggle("focus-mode");
}
document.getElementById("btn-focus").addEventListener("click", toggleFocus);
document.getElementById("focus-exit").addEventListener("click", () => document.body.classList.remove("focus-mode"));
// Capture phase so F9/Esc work even when CodeMirror has focus.
document.addEventListener("keydown", (e) => {
  if (e.key === "F9") { e.preventDefault(); e.stopPropagation(); toggleFocus(); }
  else if (e.key === "Escape" && document.body.classList.contains("focus-mode")) {
    e.preventDefault(); e.stopPropagation(); document.body.classList.remove("focus-mode");
  }
}, true);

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
          el.textContent = t("mermaidFail");
        }
      }
    } catch { /* leave slots */ }
  }
  // Code copy buttons
  root.querySelectorAll("pre").forEach((pre) => {
    if (pre.querySelector(".code-copy")) return;
    const btn = document.createElement("button");
    btn.className = "code-copy";
    btn.textContent = t("copy");
    btn.addEventListener("click", async () => {
      const code = pre.querySelector("code");
      try { await navigator.clipboard.writeText(code ? code.textContent : pre.textContent); } catch { /* ignore */ }
      btn.textContent = t("copied");
      setTimeout(() => { btn.textContent = t("copy"); }, 1200);
    });
    pre.appendChild(btn);
  });
  // Heading anchor copy
  root.querySelectorAll("h1, h2, h3").forEach((h) => {
    if (!h.id || h.querySelector(".heading-anchor")) return;
    const a = document.createElement("a");
    a.className = "heading-anchor";
    a.textContent = "#";
    a.title = t("copyHeadingLink");
    a.addEventListener("click", async (e) => {
      e.preventDefault();
      try { await navigator.clipboard.writeText("#" + h.id); } catch { /* ignore */ }
      showNotice(t("headingLinkCopied", { id: h.id }));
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
  if (mod && key === "o") { e.preventDefault(); document.getElementById("btn-open").click(); }
  else if (mod && key === "n" && e.shiftKey) { e.preventDefault(); window.api.newWindow(); }
  else if (mod && key === "s") { e.preventDefault(); e.shiftKey ? saveAs() : saveCurrent(); }
  else if (mod && key === "n" && !e.shiftKey) { e.preventDefault(); newDoc(); }
  else if (mod && key === "e") { e.preventDefault(); setEditing(!editing); }
  else if (mod && key === "h") { e.preventDefault(); showReplace(); }
  else if (mod && key === ",") { e.preventDefault(); toggleSettings(); }
  else if (mod && key === "b" && editing) { e.preventDefault(); TOOLS.bold(); }
  else if (mod && key === "i" && editing) { e.preventDefault(); TOOLS.italic(); }
  else if (mod && key === "k" && editing) { e.preventDefault(); TOOLS.link(); }
  else if (e.key === "F9") { e.preventDefault(); toggleFocus(); }
  else if (e.key === "?" && !typing) { e.preventDefault(); showHelp(); }
  else if (e.key === "Escape") { closeSettings(); replaceBar.hidden = true; document.body.classList.remove("focus-mode"); }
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
  if (window.innerWidth < 900 && !(settings && settings.view && "tocOpen" in settings.view)) viewSettings.tocOpen = false;
  updateTocVisibility();
  markMissingRecent();
})();

// ---------- v1.3: tabs ----------
const tabs = [];
let activeTabId = null;
let tabSeq = 0;
function activeTab() { return tabs.find((x) => x.id === activeTabId) || null; }
function snapshotActiveTab() {
  const tab = activeTab();
  if (!tab) return;
  tab.path = currentPath;
  tab.content = editorEl.value;
  tab.savedContent = savedContent;
  tab.dirty = dirty;
  tab.editing = editing;
  tab.scroll = document.getElementById("content").scrollTop;
  tab.title = currentPath ? baseName(currentPath) : t("untitledFile");
}
function aggregateDirty() {
  const any = tabs.some((x) => x.id === activeTabId ? dirty : x.dirty);
  window.__mdDirty = any;
  window.api.setDirty(any).catch(() => {});
}
window.__tabSync = () => { snapshotActiveTab(); renderTabs(); aggregateDirty(); };
function renderTabs() {
  const bar = document.getElementById("tabs");
  bar.innerHTML = "";
  tabs.forEach((tab) => {
    const el = document.createElement("div");
    el.className = "tab" + (tab.id === activeTabId ? " active" : "") + ((tab.id === activeTabId ? dirty : tab.dirty) ? " dirty" : "");
    el.title = tab.path || tab.title;
    const label = document.createElement("span");
    label.className = "tab-label";
    label.textContent = ((tab.id === activeTabId ? dirty : tab.dirty) ? "● " : "") + (tab.path ? baseName(tab.path) : tab.title);
    const close = document.createElement("button");
    close.className = "tab-close";
    close.textContent = "✕";
    close.title = t("closeTab");
    close.addEventListener("click", (e) => { e.stopPropagation(); closeTab(tab.id); });
    el.appendChild(label);
    el.appendChild(close);
    el.addEventListener("click", () => switchTab(tab.id));
    el.addEventListener("auxclick", (e) => { if (e.button === 1) { e.preventDefault(); closeTab(tab.id); } });
    bar.appendChild(el);
  });
}
async function loadTab(tab) {
  activeTabId = tab.id;
  currentPath = tab.path;
  savedContent = tab.savedContent;
  editorEl.value = tab.content;
  document.getElementById("content-title").textContent = tab.path ? baseName(tab.path) : tab.title;
  document.getElementById("content-path").textContent = tab.path || t("untitledPath");
  document.title = `${tab.path ? baseName(tab.path) : tab.title} - ${t("appName")}`;
  setEditing(!!tab.editing);
  dirty = tab.dirty;
  window.__mdDirty = dirty;
  document.getElementById("status-dirty").textContent = dirty ? t("unsaved") : "";
  const titleEl2 = document.getElementById("content-title");
  titleEl2.textContent = (dirty ? "● " : "") + titleEl2.textContent.replace(/^● /, "");
  titleEl2.classList.toggle("dirty", dirty);
  document.getElementById("btn-save").classList.toggle("dirty", dirty);
  document.getElementById("btn-save").hidden = !editing && !dirty;
  if (tab.path || tab.content) {
    await renderMarkdown(tab.content, tab.path);
    document.getElementById("content").scrollTop = tab.scroll || 0;
  }
  updateEditorChrome();
  renderTabs();
  aggregateDirty();
  refreshRecent();
  if (tab.path) refreshDirTree(dirName(tab.path));
}
async function switchTab(id) {
  if (id === activeTabId) return;
  snapshotActiveTab();
  const tab = tabs.find((x) => x.id === id);
  if (tab) await loadTab(tab);
}
async function closeTab(id) {
  const tab = tabs.find((x) => x.id === id);
  if (!tab) return;
  if (id !== activeTabId) await switchTab(id);
  if (!(await confirmDiscardIfDirty())) return;
  const idx = tabs.findIndex((x) => x.id === id);
  const [removed] = tabs.splice(idx, 1);
  if (removed.path && !tabs.some((x) => x.path === removed.path)) {
    window.api.unwatchFile(removed.path).catch(() => {});
  }
  if (!tabs.length) {
    activeTabId = null;
    currentPath = null;
    savedContent = "";
    editorEl.value = "";
    setEditing(false);
    dirty = false;
    document.getElementById("content").innerHTML =
      `<div id="placeholder"><img class="placeholder-icon" src="assets/icon.png" alt="">` +
      `<p>${t("placeholder")}</p><p class="hint">${t("placeholderHint")}</p></div>`;
    document.getElementById("content-title").textContent = t("noFile");
    document.getElementById("content-path").textContent = "";
    document.getElementById("toc").innerHTML = "";
    renderTabs();
    aggregateDirty();
    return;
  }
  await loadTab(tabs[Math.min(idx, tabs.length - 1)]);
}
async function confirmCloseAllTabs() {
  snapshotActiveTab();
  for (const tab of [...tabs]) {
    if (tab.dirty) {
      await switchTab(tab.id);
      if (!(await confirmDiscardIfDirty())) return false;
      snapshotActiveTab();
    }
  }
  return true;
}
const _openFileTabs = openFile;
openFile = async function (filePath) {
  if (!filePath) return;
  const existing = tabs.find((x) => x.path === filePath);
  if (existing) { await switchTab(existing.id); return; }
  snapshotActiveTab();
  const tab = { id: ++tabSeq, path: filePath, content: "", savedContent: "", dirty: false, editing: false, scroll: 0, title: baseName(filePath) };
  tabs.push(tab);
  activeTabId = tab.id;
  dirty = false;
  setEditing(false); // new file: preview mode, don't inherit previous tab's editing
  await _openFileTabs(filePath);
  if (!currentPath) { // open failed: drop the tab
    tabs.splice(tabs.indexOf(tab), 1);
    if (tabs.length) await loadTab(tabs[tabs.length - 1]); else { activeTabId = null; renderTabs(); }
    return;
  }
  snapshotActiveTab();
  renderTabs();
  aggregateDirty();
};
const _newDocTabs = newDoc;
newDoc = async function () {
  snapshotActiveTab();
  const tab = { id: ++tabSeq, path: null, content: "", savedContent: "", dirty: false, editing: true, scroll: 0, title: t("untitledFile") };
  tabs.push(tab);
  activeTabId = tab.id;
  dirty = false;
  await _newDocTabs();
  snapshotActiveTab();
  renderTabs();
  aggregateDirty();
};
const _saveAsTabs = saveAs;
saveAs = async function () {
  const r = await _saveAsTabs();
  if (r) { snapshotActiveTab(); renderTabs(); }
  return r;
};
document.getElementById("btn-new-tab").addEventListener("click", () => newDoc());
document.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key === "Tab") {
    e.preventDefault();
    if (tabs.length < 2) return;
    const idx = tabs.findIndex((x) => x.id === activeTabId);
    const next = tabs[(idx + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length];
    switchTab(next.id);
  } else if (mod && e.key.toLowerCase() === "w") {
    e.preventDefault();
    if (activeTabId !== null) closeTab(activeTabId);
  }
});
// Inactive tab files changed on disk: refresh silently if not dirty.
window.api.onFileChanged(async (filePath) => {
  const tab = tabs.find((x) => x.path === filePath && x.id !== activeTabId);
  if (!tab || tab.dirty) return;
  try {
    const r = await window.api.readFile(filePath);
    tab.content = r.content;
    tab.savedContent = r.content;
  } catch { /* ignore */ }
});

// ---------- v1.3: code block line numbers + language label ----------
const _renderV13 = renderMarkdown;
renderMarkdown = async function (raw, filePath) {
  await _renderV13(raw, filePath);
  const root = document.getElementById("md-viewer-content");
  if (!root) return;
  root.querySelectorAll("pre").forEach((pre) => {
    if (pre.parentElement.classList.contains("code-wrap")) return;
    const code = pre.querySelector("code");
    const langClass = code ? [...code.classList].find((c) => c.startsWith("language-")) : null;
    const wrap = document.createElement("div");
    wrap.className = "code-wrap";
    const head = document.createElement("div");
    head.className = "code-head";
    const lang = document.createElement("span");
    lang.className = "code-lang";
    lang.textContent = langClass ? langClass.slice("language-".length) : "text";
    head.appendChild(lang);
    const copyBtn = pre.querySelector(".code-copy");
    if (copyBtn) head.appendChild(copyBtn);
    const body = document.createElement("div");
    body.className = "code-body";
    const gutter = document.createElement("div");
    gutter.className = "code-gutter";
    const lineCount = (code ? code.textContent : pre.textContent).replace(/\n$/, "").split("\n").length;
    gutter.textContent = Array.from({ length: lineCount }, (_, i) => i + 1).join("\n");
    pre.parentNode.insertBefore(wrap, pre);
    body.appendChild(gutter);
    body.appendChild(pre);
    wrap.appendChild(head);
    wrap.appendChild(body);
  });
};

// ---------- v1.3: image click to zoom ----------
(function () {
  const viewer = document.getElementById("img-viewer");
  const img = document.getElementById("img-viewer-img");
  const val = document.getElementById("img-zoom-val");
  let scale = 1, tx = 0, ty = 0, dragging = null;
  function apply() {
    img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    val.textContent = Math.round(scale * 100) + "%";
  }
  function open(src) { img.src = src; scale = 1; tx = 0; ty = 0; apply(); viewer.hidden = false; }
  function close() { viewer.hidden = true; img.removeAttribute("src"); }
  document.getElementById("content").addEventListener("click", (e) => {
    const target = e.target.closest("#md-viewer-content img");
    if (target && target.src) { e.preventDefault(); open(target.src); }
  });
  document.getElementById("img-viewer-close").addEventListener("click", close);
  document.getElementById("img-zoom-in").addEventListener("click", () => { scale = Math.min(8, scale * 1.25); apply(); });
  document.getElementById("img-zoom-out").addEventListener("click", () => { scale = Math.max(0.1, scale / 1.25); apply(); });
  viewer.addEventListener("wheel", (e) => {
    e.preventDefault();
    scale = Math.min(8, Math.max(0.1, scale * (e.deltaY < 0 ? 1.1 : 0.9)));
    apply();
  }, { passive: false });
  img.addEventListener("pointerdown", (e) => { dragging = { x: e.clientX - tx, y: e.clientY - ty }; img.setPointerCapture(e.pointerId); });
  img.addEventListener("pointermove", (e) => { if (dragging) { tx = e.clientX - dragging.x; ty = e.clientY - dragging.y; apply(); } });
  img.addEventListener("pointerup", () => { dragging = null; });
  viewer.addEventListener("click", (e) => { if (e.target === viewer) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !viewer.hidden) close(); });
})();

// ---------- v1.3: language init + switching ----------
window.__onLangChange = () => {
  renderTabs();
  refreshRecent();
  if (currentTreeRoot) refreshDirTree(currentTreeRoot);
  setEditing(editing);
  updateEditorChrome();
  const tab = activeTab();
  if (tab && !tab.path) document.getElementById("content-path").textContent = t("untitledPath");
  if (!tabs.length) document.getElementById("content-title").textContent = t("noFile");
};
document.getElementById("set-lang").addEventListener("change", async (e) => {
  const pref = e.target.value;
  window.__langPref = pref;
  const resolved = await window.api.setLang(pref).catch(() => null);
  setLang(resolved || (pref === "auto" ? (navigator.language.startsWith("zh") ? "zh-CN" : "en") : pref));
});
(async () => {
  const settings = await window.api.getSettings().catch(() => null);
  window.__langPref = (settings && settings.lang) || "auto";
  const resolved = settings && settings.resolvedLang;
  setLang(resolved || (navigator.language.startsWith("zh") ? "zh-CN" : "en"));
})();
