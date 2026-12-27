const { app, BrowserWindow, ipcMain, dialog, shell, Menu, protocol, net } = require("electron");
const { pathToFileURL } = require("url");
// Custom protocol serving downloaded offline models to the renderer (fetch-able).
protocol.registerSchemesAsPrivileged([
  { scheme: "mdmodel", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");

// ---------- Settings store (userData, survives packaging) ----------
let settings = { theme: "dark", recent: [], view: null, windowBounds: null, lastFile: null, scrollPositions: {}, lang: "auto", translate: null };
let settingsFile = null;

function settingsPath() {
  if (!settingsFile) settingsFile = path.join(app.getPath("userData"), "settings.json");
  return settingsFile;
}

function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath(), "utf8"));
    if (raw && typeof raw === "object") {
      if (raw.theme === "dark" || raw.theme === "light") settings.theme = raw.theme;
      if (Array.isArray(raw.recent)) settings.recent = raw.recent.filter((p) => typeof p === "string").slice(0, 20);
      if (raw.view && typeof raw.view === "object") settings.view = raw.view;
      if (raw.windowBounds && typeof raw.windowBounds === "object") settings.windowBounds = raw.windowBounds;
      if (typeof raw.lastFile === "string") settings.lastFile = raw.lastFile;
      if (raw.scrollPositions && typeof raw.scrollPositions === "object") settings.scrollPositions = raw.scrollPositions;
      if (typeof raw.lang === "string") settings.lang = raw.lang;
      if (raw.translate && typeof raw.translate === "object") settings.translate = raw.translate;
    }
  } catch { /* first run: defaults (dark theme) */ }
  return settings;
}

let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await fsp.mkdir(path.dirname(settingsPath()), { recursive: true });
      const tmp = settingsPath() + ".tmp";
      await fsp.writeFile(tmp, JSON.stringify(settings, null, 2), "utf8");
      await fsp.rename(tmp, settingsPath());
    } catch { /* non-fatal */ }
  }, 100);
}

// ---------- Windows ----------
const windows = new Set();
const watchers = new Map(); // webContents.id -> { watcher, filePath, timer }

function isExternalUrl(url) {
  return /^https?:\/\//i.test(url) || /^mailto:/i.test(url);
}

function createWindow(mdPath) {
  const b = settings.windowBounds || {};
  const win = new BrowserWindow({
    width: b.width || 1280,
    height: b.height || 800,
    x: typeof b.x === "number" ? b.x : undefined,
    y: typeof b.y === "number" ? b.y : undefined,
    minWidth: 800,
    minHeight: 500,
    title: "MD 查看器",
    frame: false, // custom in-app titlebar (themed, merged with tabs)
    thickFrame: true, // keep Windows edge-resize / snap / shadow
    icon: path.join(__dirname, "assets", "icon.png"),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    backgroundColor: settings.view && settings.view.preset === "sepia" ? "#f4ecd8"
      : settings.theme === "dark" ? "#0f0f1a" : "#f8f9fa",
  });
  windows.add(win);
  const wcId = win.webContents.id; // capture now: webContents is destroyed by 'closed'
  win.removeMenu(); // no native menu bar (also stops Alt from popping it up)
  win.setMenuBarVisibility(false);
  let boundsTimer = null;
  const saveBounds = () => {
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(() => {
      if (!win.isDestroyed() && !win.isMaximized()) { settings.windowBounds = win.getBounds(); saveSettings(); }
    }, 400);
  };
  win.on("resize", saveBounds);
  win.on("move", saveBounds);
  win.on("close", (event) => {
    if (!win._forceClose && win._dirty && !win.isDestroyed() && !win.webContents.isDestroyed()) {
      event.preventDefault();
      win.webContents.send("confirm-close");
    }
  });
  win.once("ready-to-show", () => { if (!win.isDestroyed()) win.show(); });
  const sendWindowState = () => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send("window-state", { maximized: win.isMaximized(), fullScreen: win.isFullScreen() });
    }
  };
  win.on("maximize", sendWindowState);
  win.on("unmaximize", sendWindowState);
  win.on("enter-full-screen", sendWindowState);
  win.on("leave-full-screen", sendWindowState);
  win.webContents.once("did-finish-load", sendWindowState);
  win.on("closed", () => {
    clearTimeout(boundsTimer);
    windows.delete(win);
    stopWatch(wcId);
  });

  // External links open in the system browser, never navigate this window away.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalUrl(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    const indexUrl = "file://" + path.join(__dirname, "index.html").replace(/\\/g, "/");
    if (url === indexUrl || url.startsWith(indexUrl + "#")) return;
    event.preventDefault();
    if (isExternalUrl(url)) shell.openExternal(url);
  });

  win.loadFile(path.join(__dirname, "index.html"));
  if (mdPath) {
    win.webContents.once("did-finish-load", () => {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send("open-file", mdPath);
    });
  }
  return win;
}


const MENU_I18N = {
  "zh-CN": { file: "文件", open: "打开文件…", newDoc: "新建文档", newWindow: "新窗口", save: "保存", saveAs: "另存为…",
    exportHtml: "导出 HTML…", exportPdf: "导出 PDF…", quit: "退出", edit: "编辑", copy: "复制", selectAll: "全选",
    find: "查找…", view: "视图", reload: "重新加载", devTools: "开发者工具", resetZoom: "实际大小", zoomIn: "放大", zoomOut: "缩小",
    openTitle: "打开 Markdown 文件", allFiles: "所有文件", saveAsTitle: "另存为", untitled: "未命名.md",
    openFolder: "打开文件夹", pickImage: "选择图片", images: "图片", exportHtmlTitle: "导出 HTML", exportPdfTitle: "导出 PDF" },
  en: { file: "File", open: "Open File…", newDoc: "New Document", newWindow: "New Window", save: "Save", saveAs: "Save As…",
    exportHtml: "Export HTML…", exportPdf: "Export PDF…", quit: "Quit", edit: "Edit", copy: "Copy", selectAll: "Select All",
    find: "Find…", view: "View", reload: "Reload", devTools: "Developer Tools", resetZoom: "Actual Size", zoomIn: "Zoom In", zoomOut: "Zoom Out",
    openTitle: "Open Markdown File", allFiles: "All Files", saveAsTitle: "Save As", untitled: "Untitled.md",
    openFolder: "Open Folder", pickImage: "Choose Image", images: "Images", exportHtmlTitle: "Export HTML", exportPdfTitle: "Export PDF" },
};
function resolvedLang() {
  if (settings.lang === "en" || settings.lang === "zh-CN") return settings.lang;
  try { return app.getLocale().toLowerCase().startsWith("zh") ? "zh-CN" : "en"; } catch { return "zh-CN"; }
}
function L(key) { return MENU_I18N[resolvedLang()][key] || key; }

// ---------- File watching (auto-refresh, per window) ----------
function stopWatch(id, filePath) {
  const map = watchers.get(id);
  if (!map) return;
  const paths = filePath ? [filePath] : [...map.keys()];
  for (const p of paths) {
    const entry = map.get(p);
    if (!entry) continue;
    clearTimeout(entry.timer);
    try { entry.watcher.close(); } catch { /* already closed */ }
    map.delete(p);
  }
  if (!map.size) watchers.delete(id);
}

function startWatch(sender, filePath) {
  const senderId = sender.id; // capture: sender may be destroyed when callbacks fire
  stopWatch(senderId, filePath);
  let watcher;
  try {
    watcher = fs.watch(filePath, () => {
      const map = watchers.get(senderId);
      const entry = map && map.get(filePath);
      if (!entry) return;
      clearTimeout(entry.timer);
      entry.timer = setTimeout(() => {
        if (!sender.isDestroyed()) sender.send("file-changed", filePath);
        // Editors that save via rename kill the watch; re-arm it.
        const m2 = watchers.get(senderId);
        if (m2 && m2.get(filePath) === entry) startWatch(sender, filePath);
      }, 250);
    });
    watcher.on("error", () => {});
  } catch {
    return;
  }
  if (!watchers.has(senderId)) watchers.set(senderId, new Map());
  watchers.get(senderId).set(filePath, { watcher, filePath, timer: null });
}

// ---------- IPC ----------
ipcMain.handle("read-file", async (_e, filePath) => {
  const content = await fsp.readFile(filePath, "utf8");
  return { content, path: filePath, name: path.basename(filePath), dir: path.dirname(filePath) };
});

const MIME = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".bmp": "image/bmp", ".ico": "image/x-icon", ".avif": "image/avif",
};

async function fileAsDataUrl(absPath) {
  try {
    const buf = await fsp.readFile(absPath);
    const mime = MIME[path.extname(absPath).toLowerCase()] || "application/octet-stream";
    return `data:${mime};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

// Resolve an image src relative to the markdown file, using real path logic
// so Windows backslash paths and ../ segments work.
ipcMain.handle("resolve-image", async (_e, mdPath, src) => {
  if (!mdPath || !src) return null;
  let decoded = src;
  try { decoded = decodeURIComponent(src); } catch { /* keep raw */ }
  const abs = path.isAbsolute(decoded) ? decoded : path.resolve(path.dirname(mdPath), decoded);
  return fileAsDataUrl(abs);
});

ipcMain.handle("read-dir", async (_e, dirPath) => {
  try {
    const entries = await fsp.readdir(dirPath, { withFileTypes: true });
    return {
      dir: dirPath,
      parent: path.dirname(dirPath) !== dirPath ? path.dirname(dirPath) : null,
      entries: entries
        .filter((e) => e.isDirectory() || /\.(md|markdown|txt)$/i.test(e.name))
        .map((e) => ({ name: e.name, isDir: e.isDirectory(), path: path.join(dirPath, e.name) }))
        .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1)),
    };
  } catch {
    return { dir: dirPath, parent: null, entries: [] };
  }
});

ipcMain.handle("open-dialog", async (event) => {
  let win = BrowserWindow.fromWebContents(event.sender); if (win && win.isDestroyed()) win = null;
  const result = await dialog.showOpenDialog(win, {
    title: L("openTitle"),
    properties: ["openFile"],
    filters: [
      { name: "Markdown", extensions: ["md", "markdown", "txt"] },
      { name: L("allFiles"), extensions: ["*"] },
    ],
  });
  return result.canceled || !result.filePaths.length ? null : result.filePaths[0];
});

ipcMain.handle("new-window", async () => { createWindow(null); });

ipcMain.handle("get-settings", async () => ({ ...JSON.parse(JSON.stringify(settings)), resolvedLang: resolvedLang() }));

ipcMain.handle("set-theme", async (_e, theme) => {
  if (theme === "dark" || theme === "light") {
    settings.theme = theme;
    saveSettings();
  }
  return settings.theme;
});

ipcMain.handle("list-recent", async () => [...settings.recent]);

ipcMain.handle("add-recent", async (_e, filePath) => {
  settings.recent = [filePath, ...settings.recent.filter((p) => p !== filePath)].slice(0, 20);
  settings.lastFile = filePath;
  saveSettings();
  return [...settings.recent];
});

ipcMain.handle("watch-file", async (event, filePath) => {
  if (filePath) startWatch(event.sender, filePath);
});
ipcMain.handle("unwatch-file", async (event, filePath) => stopWatch(event.sender.id, filePath));
ipcMain.handle("set-lang", async (_e, lang) => {
  settings.lang = ["auto", "zh-CN", "en"].includes(lang) ? lang : "auto";
  saveSettings();
  return resolvedLang();
});
ipcMain.handle("set-translate-settings", async (_e, cfg) => {
  settings.translate = cfg && typeof cfg === "object" ? cfg : null;
  saveSettings();
  return true;
});
const { translateText, listModels } = require("./translate-core");
ipcMain.handle("translate", async (_e, text, target) => {
  try {
    const out = await translateText(settings.translate || {}, String(text || ""), target || "en");
    return { ok: true, text: out };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
});

ipcMain.handle("list-models", async (_e, cfg) => {
  try {
    const models = await listModels(cfg || {});
    return { ok: true, models };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
});
ipcMain.handle("open-external", async (_e, url) => {
  if (isExternalUrl(url)) await shell.openExternal(url);
});

// Resolve a relative link (e.g. another .md) against the current file.
ipcMain.handle("resolve-relative", async (_e, baseFile, rel) => {
  if (!baseFile || !rel) return null;
  let decoded = rel.split("#")[0];
  try { decoded = decodeURIComponent(decoded); } catch { /* keep raw */ }
  if (!decoded) return null;
  return path.isAbsolute(decoded) ? decoded : path.resolve(path.dirname(baseFile), decoded);
});


// ---------- Editor / export / drafts / misc IPC ----------
const crypto = require("crypto");
ipcMain.handle("save-file", async (_e, filePath, content) => {
  await fsp.writeFile(filePath, content, "utf8");
  return { path: filePath, name: path.basename(filePath), dir: path.dirname(filePath) };
});
ipcMain.handle("save-dialog", async (event, defaultName) => {
  let win = BrowserWindow.fromWebContents(event.sender); if (win && win.isDestroyed()) win = null;
  const r = await dialog.showSaveDialog(win, {
    title: L("saveAsTitle"), defaultPath: defaultName || L("untitled"),
    filters: [{ name: "Markdown", extensions: ["md", "markdown"] }, { name: L("allFiles"), extensions: ["*"] }],
  });
  return r.canceled ? null : r.filePath;
});
ipcMain.handle("open-folder-dialog", async (event) => {
  let win = BrowserWindow.fromWebContents(event.sender); if (win && win.isDestroyed()) win = null;
  const r = await dialog.showOpenDialog(win, { title: L("openFolder"), properties: ["openDirectory"] });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
});
ipcMain.handle("pick-image", async (event) => {
  let win = BrowserWindow.fromWebContents(event.sender); if (win && win.isDestroyed()) win = null;
  const r = await dialog.showOpenDialog(win, {
    title: L("pickImage"), properties: ["openFile"],
    filters: [{ name: L("images"), extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"] }],
  });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
});
ipcMain.handle("relative-path", async (_e, fromFile, toFile) =>
  path.relative(path.dirname(fromFile), toFile).split(path.sep).join("/"));
ipcMain.handle("check-exists", async (_e, paths) => {
  const out = {};
  for (const p of paths || []) { try { await fsp.access(p); out[p] = true; } catch { out[p] = false; } }
  return out;
});
ipcMain.handle("set-view-settings", async (_e, view) => { settings.view = view; saveSettings(); return view; });
ipcMain.handle("set-scroll", async (_e, filePath, top) => {
  if (filePath) { settings.scrollPositions[filePath] = top; saveSettings(); }
});
ipcMain.handle("set-dirty", async (event, dirty) => {
  let win = BrowserWindow.fromWebContents(event.sender); if (win && win.isDestroyed()) win = null;
  if (win && !win.isDestroyed()) win._dirty = !!dirty;
});
ipcMain.handle("force-close", async (event) => {
  let win = BrowserWindow.fromWebContents(event.sender); if (win && win.isDestroyed()) win = null;
  if (win && !win.isDestroyed()) { win._forceClose = true; win.close(); }
});
ipcMain.handle("window-control", async (event, action) => {
  let win = BrowserWindow.fromWebContents(event.sender); if (win && win.isDestroyed()) win = null;
  if (!win) return null;
  if (action === "minimize") win.minimize();
  else if (action === "toggle-maximize") { if (win.isMaximized()) win.unmaximize(); else win.maximize(); }
  else if (action === "close") win.close(); // dirty-close guard intercepts as usual
  return { maximized: win.isMaximized(), fullScreen: win.isFullScreen() };
});
ipcMain.handle("export-html", async (event, html, defaultName) => {
  let win = BrowserWindow.fromWebContents(event.sender); if (win && win.isDestroyed()) win = null;
  const r = await dialog.showSaveDialog(win, {
    title: L("exportHtmlTitle"), defaultPath: defaultName || "export.html",
    filters: [{ name: "HTML", extensions: ["html"] }],
  });
  if (r.canceled) return null;
  await fsp.writeFile(r.filePath, html, "utf8");
  return r.filePath;
});
ipcMain.handle("export-pdf", async (event, defaultName) => {
  let win = BrowserWindow.fromWebContents(event.sender); if (win && win.isDestroyed()) win = null;
  const r = await dialog.showSaveDialog(win, {
    title: L("exportPdfTitle"), defaultPath: defaultName || "export.pdf",
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (r.canceled) return null;
  if (event.sender.isDestroyed()) return null;
  const pdf = await event.sender.printToPDF({ printBackground: true, pageSize: "A4" });
  await fsp.writeFile(r.filePath, pdf);
  return r.filePath;
});
ipcMain.handle("save-image-asset", async (_e, mdPath, fileName, base64) => {
  const assetsDir = path.join(path.dirname(mdPath), "assets");
  await fsp.mkdir(assetsDir, { recursive: true });
  const safe = (fileName || "image.png").replace(/[^\w.\-\u4e00-\u9fa5]/g, "_");
  let target = path.join(assetsDir, safe);
  if (fs.existsSync(target)) {
    const ext = path.extname(safe), stem = path.basename(safe, ext);
    target = path.join(assetsDir, `${stem}-${Date.now()}${ext}`);
  }
  await fsp.writeFile(target, Buffer.from(base64, "base64"));
  return path.relative(path.dirname(mdPath), target).split(path.sep).join("/");
});

// ---------- Translation cache (userData; key = path+content hash+target+provider) ----------
let trCache = null;
function trCacheFile() { return path.join(app.getPath("userData"), "translate-cache.json"); }
function loadTrCache() {
  if (trCache) return trCache;
  try { trCache = JSON.parse(fs.readFileSync(trCacheFile(), "utf8")); } catch { trCache = { entries: {} }; }
  if (!trCache.entries) trCache.entries = {};
  return trCache;
}
function saveTrCache() {
  const cache = loadTrCache();
  // Auto-prune: keep newest 50 entries and at most ~2M chars of translation.
  const sorted = Object.entries(cache.entries).sort((a, b) => (b[1].time || 0) - (a[1].time || 0));
  let chars = 0; const keep = {};
  for (const [k, v] of sorted.slice(0, 50)) {
    chars += (v.translated || "").length;
    if (chars > 2000000 && Object.keys(keep).length) break;
    keep[k] = v;
  }
  cache.entries = keep;
  try {
    fs.mkdirSync(path.dirname(trCacheFile()), { recursive: true });
    const tmp = trCacheFile() + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(cache), "utf8");
    fs.renameSync(tmp, trCacheFile());
  } catch { /* non-fatal */ }
}
function trCacheKey(req) {
  const hash = crypto.createHash("sha256").update(String(req.text || "")).digest("hex");
  return [req.path || "", hash, req.target || "", req.provider || ""].join("|");
}
ipcMain.handle("translate-cache-get", async (_e, req) => {
  const entry = loadTrCache().entries[trCacheKey(req || {})];
  return entry ? { translated: entry.translated, time: entry.time } : null;
});
ipcMain.handle("translate-cache-set", async (_e, req) => {
  if (!req || typeof req.translated !== "string") return false;
  loadTrCache().entries[trCacheKey(req)] = { translated: req.translated, time: Date.now(), path: req.path || "" };
  saveTrCache();
  return true;
});
ipcMain.handle("translate-cache-clear", async () => {
  trCache = { entries: {} };
  saveTrCache();
  return true;
});

function draftFile(filePath) {
  const key = crypto.createHash("sha1").update(filePath || "untitled").digest("hex");
  return path.join(app.getPath("userData"), "drafts", key + ".json");
}
ipcMain.handle("draft-save", async (_e, filePath, content) => {
  const f = draftFile(filePath);
  await fsp.mkdir(path.dirname(f), { recursive: true });
  await fsp.writeFile(f, JSON.stringify({ path: filePath, content, time: Date.now() }), "utf8");
});
ipcMain.handle("draft-load", async (_e, filePath) => {
  try { return JSON.parse(await fsp.readFile(draftFile(filePath), "utf8")); } catch { return null; }
});
ipcMain.handle("draft-clear", async (_e, filePath) => {
  try { await fsp.unlink(draftFile(filePath)); } catch { /* none */ }
});


// ---------- Offline translation models (OPUS-MT quantized ONNX, userData) ----------
const OFFLINE_MODELS = {
  "zh-en": { repo: "Xenova/opus-mt-zh-en", files: {
    "config.json": 1389, "generation_config.json": 293, "tokenizer.json": 6381339,
    "tokenizer_config.json": 282, "vocab.json": 1747906, "source.spm": 804677,
    "target.spm": 806530, "special_tokens_map.json": 74,
    "onnx/encoder_model_quantized.onnx": 52899742,
    "onnx/decoder_model_merged_quantized.onnx": 60212804 } },
  "en-zh": { repo: "Xenova/opus-mt-en-zh", files: {
    "config.json": 1503, "generation_config.json": 293, "tokenizer.json": 6380952,
    "tokenizer_config.json": 282, "vocab.json": 1747795, "source.spm": 806435,
    "target.spm": 804600, "special_tokens_map.json": 74,
    "onnx/encoder_model_quantized.onnx": 52899742,
    "onnx/decoder_model_merged_quantized.onnx": 60212804 } },
};
function modelsRoot() { return path.join(app.getPath("userData"), "models"); }
function modelDir(dir) { return path.join(modelsRoot(), "Xenova", "opus-mt-" + dir); }
function offlineModelStatus() {
  const out = {};
  for (const [dir, def] of Object.entries(OFFLINE_MODELS)) {
    let size = 0, complete = true;
    for (const [file, expected] of Object.entries(def.files)) {
      try {
        const st = fs.statSync(path.join(modelDir(dir), file));
        size += st.size;
        if (st.size !== expected) complete = false;
      } catch { complete = false; }
    }
    out[dir] = { downloaded: complete, size,
      total: Object.values(def.files).reduce((a, b) => a + b, 0) };
  }
  return out;
}
async function downloadModelFile(sender, dir, file, expected, progress) {
  const dest = path.join(modelDir(dir), file);
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  try { if ((await fsp.stat(dest)).size === expected) { progress.done += expected; return; } } catch { /* download */ }
  const part = dest + ".part";
  let lastErr = null;
  for (const host of ["https://huggingface.co", "https://hf-mirror.com"]) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        let offset = 0;
        try { offset = (await fsp.stat(part)).size; if (offset > expected) { await fsp.rm(part); offset = 0; } } catch { /* fresh */ }
        const url = `${host}/${OFFLINE_MODELS[dir].repo}/resolve/main/${file}`;
        const res = await fetch(url, { headers: offset ? { Range: `bytes=${offset}-` } : {} });
        if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
        const append = offset > 0 && res.status === 206;
        if (!append) offset = 0;
        const ws = fs.createWriteStream(part, { flags: append ? "a" : "w" });
        let received = offset;
        for await (const chunk of res.body) {
          ws.write(chunk);
          received += chunk.length;
          if (sender && !sender.isDestroyed()) {
            sender.send("offline-model-progress", { direction: dir, file,
              downloaded: progress.done + received, total: progress.total,
              percent: Math.min(100, Math.round((progress.done + received) / progress.total * 100)) });
          }
        }
        await new Promise((resolve, reject) => { ws.end(resolve); ws.on("error", reject); });
        const size = (await fsp.stat(part)).size;
        if (size !== expected) throw new Error(`size mismatch ${file}: ${size} != ${expected}`);
        await fsp.rename(part, dest);
        progress.done += expected;
        return;
      } catch (err) { lastErr = err; }
    }
  }
  throw new Error(`download failed ${file}: ${lastErr && lastErr.message || lastErr}`);
}
let modelDownloading = false;
ipcMain.handle("offline-model-status", async () => offlineModelStatus());
ipcMain.handle("offline-model-download", async (event, direction) => {
  if (modelDownloading) return { ok: false, error: "already downloading" };
  const dirs = direction === "both" ? Object.keys(OFFLINE_MODELS) : [direction];
  if (!dirs.every((d) => OFFLINE_MODELS[d])) return { ok: false, error: "bad direction" };
  modelDownloading = true;
  try {
    const total = dirs.reduce((sum, d) =>
      sum + Object.values(OFFLINE_MODELS[d].files).reduce((a, b) => a + b, 0), 0);
    const progress = { done: 0, total };
    for (const dir of dirs) {
      for (const [file, expected] of Object.entries(OFFLINE_MODELS[dir].files)) {
        await downloadModelFile(event.sender, dir, file, expected, progress);
      }
    }
    return { ok: true, status: offlineModelStatus() };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err), status: offlineModelStatus() };
  } finally { modelDownloading = false; }
});
ipcMain.handle("offline-model-delete", async () => {
  await fsp.rm(modelsRoot(), { recursive: true, force: true });
  return offlineModelStatus();
});

// ---------- App lifecycle ----------
function mdPathFromArgv(argv) {
  return argv.slice(1).find((a) => /\.(md|markdown|txt)$/i.test(a) && !a.startsWith("-")) || null;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  // Double-clicking another .md opens a NEW window instead of replacing.
  app.on("second-instance", (_event, argv) => {
    createWindow(mdPathFromArgv(argv));
  });

  app.whenReady().then(() => {
    protocol.handle("mdmodel", (request) => {
      const url = new URL(request.url);
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
      const file = path.join(modelsRoot(), rel);
      if (!file.startsWith(modelsRoot())) return new Response("forbidden", { status: 403 });
      return net.fetch(pathToFileURL(file).toString());
    });
    loadSettings();
    Menu.setApplicationMenu(null); // in-app UI only, no native menu bar
    const startFile = mdPathFromArgv(process.argv) ||
      (settings.lastFile && fs.existsSync(settings.lastFile) ? settings.lastFile : null);
    createWindow(startFile);
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(null);
  });
}
