const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require("electron");
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");

// ---------- Settings store (userData, survives packaging) ----------
let settings = { theme: "dark", recent: [], view: null, windowBounds: null, lastFile: null, scrollPositions: {} };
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
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    backgroundColor: settings.theme === "dark" ? "#0f0f1a" : "#f8f9fa",
  });
  windows.add(win);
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
    if (!win._forceClose && win._dirty) {
      event.preventDefault();
      win.webContents.send("confirm-close");
    }
  });
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => {
    windows.delete(win);
    stopWatch(win.webContents.id);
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
      if (!win.isDestroyed()) win.webContents.send("open-file", mdPath);
    });
  }
  return win;
}

function buildMenu() {
  const sendToFocused = (action) => {
    const win = BrowserWindow.getFocusedWindow() || [...windows][0];
    if (win && !win.isDestroyed()) win.webContents.send("menu-action", action);
    else if (action === "new-window") createWindow(null);
  };
  const template = [
    {
      label: "文件",
      submenu: [
        { label: "打开文件…", accelerator: "CmdOrCtrl+O", click: () => sendToFocused("open-file-dialog") },
        { label: "新建文档", accelerator: "CmdOrCtrl+N", click: () => sendToFocused("new-doc") },
        { label: "新窗口", accelerator: "CmdOrCtrl+Shift+N", click: () => createWindow(null) },
        { type: "separator" },
        { label: "保存", accelerator: "CmdOrCtrl+S", click: () => sendToFocused("save") },
        { label: "另存为…", accelerator: "CmdOrCtrl+Shift+S", click: () => sendToFocused("save-as") },
        { label: "导出 HTML…", click: () => sendToFocused("export-html") },
        { label: "导出 PDF…", click: () => sendToFocused("export-pdf") },
        { type: "separator" },
        { role: "quit", label: "退出" },
      ],
    },
    {
      label: "编辑",
      submenu: [
        { role: "copy", label: "复制" },
        { role: "selectAll", label: "全选" },
        { type: "separator" },
        { label: "查找…", accelerator: "CmdOrCtrl+F", click: () => sendToFocused("find") },
      ],
    },
    {
      label: "视图",
      submenu: [
        { role: "reload", label: "重新加载" },
        { role: "toggleDevTools", label: "开发者工具" },
        { type: "separator" },
        { role: "resetZoom", label: "实际大小" },
        { role: "zoomIn", label: "放大" },
        { role: "zoomOut", label: "缩小" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------- File watching (auto-refresh, per window) ----------
function stopWatch(id) {
  const entry = watchers.get(id);
  if (!entry) return;
  clearTimeout(entry.timer);
  try { entry.watcher.close(); } catch { /* already closed */ }
  watchers.delete(id);
}

function startWatch(sender, filePath) {
  stopWatch(sender.id);
  let watcher;
  try {
    watcher = fs.watch(filePath, () => {
      const entry = watchers.get(sender.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      entry.timer = setTimeout(() => {
        if (!sender.isDestroyed()) sender.send("file-changed", filePath);
        // Editors that save via rename kill the watch; re-arm it.
        if (watchers.get(sender.id) === entry) startWatch(sender, filePath);
      }, 250);
    });
    watcher.on("error", () => {});
  } catch {
    return;
  }
  watchers.set(sender.id, { watcher, filePath, timer: null });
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
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: "打开 Markdown 文件",
    properties: ["openFile"],
    filters: [
      { name: "Markdown", extensions: ["md", "markdown", "txt"] },
      { name: "所有文件", extensions: ["*"] },
    ],
  });
  return result.canceled || !result.filePaths.length ? null : result.filePaths[0];
});

ipcMain.handle("new-window", async () => { createWindow(null); });

ipcMain.handle("get-settings", async () => JSON.parse(JSON.stringify(settings)));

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
  else stopWatch(event.sender.id);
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
  const win = BrowserWindow.fromWebContents(event.sender);
  const r = await dialog.showSaveDialog(win, {
    title: "另存为", defaultPath: defaultName || "未命名.md",
    filters: [{ name: "Markdown", extensions: ["md", "markdown"] }, { name: "所有文件", extensions: ["*"] }],
  });
  return r.canceled ? null : r.filePath;
});
ipcMain.handle("open-folder-dialog", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const r = await dialog.showOpenDialog(win, { title: "打开文件夹", properties: ["openDirectory"] });
  return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
});
ipcMain.handle("pick-image", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const r = await dialog.showOpenDialog(win, {
    title: "选择图片", properties: ["openFile"],
    filters: [{ name: "图片", extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"] }],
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
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win._dirty = !!dirty;
});
ipcMain.handle("force-close", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) { win._forceClose = true; win.close(); }
});
ipcMain.handle("export-html", async (event, html, defaultName) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const r = await dialog.showSaveDialog(win, {
    title: "导出 HTML", defaultPath: defaultName || "export.html",
    filters: [{ name: "HTML", extensions: ["html"] }],
  });
  if (r.canceled) return null;
  await fsp.writeFile(r.filePath, html, "utf8");
  return r.filePath;
});
ipcMain.handle("export-pdf", async (event, defaultName) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const r = await dialog.showSaveDialog(win, {
    title: "导出 PDF", defaultPath: defaultName || "export.pdf",
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (r.canceled) return null;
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
    loadSettings();
    buildMenu();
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
