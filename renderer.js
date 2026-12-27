// ---------- State ----------
let currentPath = null;
let tocObserver = null;

// ---------- Path helpers (handle both Windows \ and POSIX /) ----------
function baseName(p) {
  if (!p) return "";
  const parts = String(p).split(/[\\/]+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(p);
}
function dirName(p) {
  if (!p) return "";
  const s = String(p);
  const idx = Math.max(s.lastIndexOf("/"), s.lastIndexOf("\\"));
  if (idx < 0) return "";
  if (idx === 0) return s.slice(0, 1);
  // Keep drive root like "C:\" intact.
  if (/^[A-Za-z]:$/.test(s.slice(0, idx))) return s.slice(0, idx + 1);
  return s.slice(0, idx);
}

// ---------- Theme (persisted in userData via main process) ----------
const THEME_KEY = "md-viewer-theme";
function applyTheme(theme, persist) {
  const t = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  document.getElementById("btn-theme").textContent = t === "dark" ? "☀️" : "🌙";
  try { localStorage.setItem(THEME_KEY, t); } catch { /* fallback only */ }
  if (persist) window.api.setTheme(t).catch(() => {});
}

// ---------- Markdown rendering ----------
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function highlightCodeBlocks(root) {
  if (typeof hljs === "undefined") return;
  root.querySelectorAll("pre code").forEach((code) => {
    const langClass = [...code.classList].find((c) => c.startsWith("language-"));
    const lang = langClass ? langClass.slice("language-".length) : "";
    const text = code.textContent;
    try {
      if (lang && hljs.getLanguage(lang)) {
        code.innerHTML = hljs.highlight(text, { language: lang }).value;
      } else if (!lang && text.trim()) {
        code.innerHTML = hljs.highlightAuto(text).value;
      } else {
        return;
      }
      code.classList.add("hljs");
    } catch { /* leave plain code */ }
  });
}

const BROKEN_IMG = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="none" stroke="red" stroke-width="2"/><text x="50%" y="60%" text-anchor="middle" font-size="10" fill="red">?</text></svg>');

async function renderMarkdown(raw, filePath) {
  const html = marked.parse(raw, { gfm: true, breaks: true });
  const tempDiv = document.createElement("div");
  tempDiv.innerHTML = html;

  highlightCodeBlocks(tempDiv);

  // Resolve relative images through the main process (real path handling).
  const imgJobs = [];
  tempDiv.querySelectorAll("img[src]").forEach((img) => {
    const src = img.getAttribute("src");
    if (!src || src.startsWith("data:") || /^https?:\/\//i.test(src)) return;
    imgJobs.push((async () => {
      const dataUrl = filePath ? await window.api.resolveImage(filePath, src).catch(() => null) : null;
      img.setAttribute("src", dataUrl || BROKEN_IMG);
    })());
  });
  await Promise.all(imgJobs);

  const clean = DOMPurify.sanitize(tempDiv.innerHTML, {
    ALLOWED_TAGS: [
      "h1", "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "a", "strong", "em", "del",
      "ul", "ol", "li", "blockquote", "pre", "code", "table", "thead", "tbody", "tr",
      "th", "td", "img", "span", "div", "b", "i", "sub", "sup", "kbd", "mark", "small",
      "input",
    ],
    ALLOWED_ATTR: ["href", "src", "alt", "title", "class", "id", "target", "type", "checked", "disabled", "data-i"],
  });

  const contentEl = document.getElementById("content");
  contentEl.innerHTML = `<div id="md-viewer-content">${clean}</div>`;

  buildToc(contentEl);
  if (!document.getElementById("search-bar").hidden) runSearch(false);
}

function buildToc(contentEl) {
  if (tocObserver) { tocObserver.disconnect(); tocObserver = null; }
  const tocEl = document.getElementById("toc");
  tocEl.innerHTML = "";
  const headings = contentEl.querySelectorAll(
    "#md-viewer-content h1, #md-viewer-content h2, #md-viewer-content h3");
  const usedSlugs = new Map();
  headings.forEach((h) => {
    let slug = slugify(h.textContent) || "heading";
    const seen = usedSlugs.get(slug) || 0;
    usedSlugs.set(slug, seen + 1);
    if (seen > 0) slug = `${slug}-${seen + 1}`;
    h.id = slug;
    const a = document.createElement("a");
    a.href = `#${slug}`;
    a.dataset.targetId = slug;
    a.textContent = h.textContent;
    a.className = `toc-${h.tagName.toLowerCase()}`;
    a.addEventListener("click", (e) => {
      e.preventDefault();
      h.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    tocEl.appendChild(a);
  });
  window.__tocCount = headings.length;
  if (typeof updateTocVisibility === "function") updateTocVisibility();
  if (!headings.length) {
    tocEl.innerHTML = '<div style="padding:12px;color:var(--text-muted);font-size:12px;">${t("noHeadings")}</div>';
    return;
  }
  tocObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const link = tocEl.querySelector(`a[data-target-id="${CSS.escape(entry.target.id)}"]`);
        if (link) link.classList.toggle("active", entry.isIntersecting);
      });
    },
    { root: document.getElementById("content"), rootMargin: "0px 0px -70% 0px", threshold: 0 }
  );
  headings.forEach((h) => tocObserver.observe(h));
}

// ---------- File loading ----------
async function openFile(filePath) {
  if (!filePath) return;
  let result;
  try {
    result = await window.api.readFile(filePath);
  } catch {
    document.getElementById("content-title").textContent = t("openFailed");
    document.getElementById("content-path").textContent = filePath;
    return;
  }
  currentPath = result.path;
  document.getElementById("content-title").textContent = result.name || baseName(filePath);
  document.getElementById("content-path").textContent = result.path;
  document.title = `${result.name} - ${t("appName")}`;

  await window.api.addRecent(result.path).catch(() => {});
  refreshRecent();
  refreshDirTree(result.dir || dirName(result.path));
  window.api.watchFile(result.path).catch(() => {});

  const contentEl = document.getElementById("content");
  await renderMarkdown(result.content, result.path);
  contentEl.scrollTop = 0;
}

// Auto-refresh when the file changes on disk (keep scroll position).
window.api.onFileChanged(async (filePath) => {
  if (!currentPath || filePath !== currentPath) return;
  if (window.__mdDirty) return; // editor has unsaved changes; app-extra shows a notice
  if (Date.now() - (window.__mdLastSavedAt || 0) < 1500) return; // our own save
  try {
    const result = await window.api.readFile(filePath);
    const contentEl = document.getElementById("content");
    const scroll = contentEl.scrollTop;
    await renderMarkdown(result.content, result.path);
    contentEl.scrollTop = scroll;
  } catch { /* file briefly missing during save; next change retries */ }
});

// ---------- Recent files ----------
async function refreshRecent() {
  const list = await window.api.listRecent().catch(() => []);
  const ul = document.getElementById("recent-list");
  ul.innerHTML = "";
  if (!list.length) {
    const li = document.createElement("li");
    li.textContent = t("none");
    li.style.cursor = "default";
    ul.appendChild(li);
    return;
  }
  list.forEach((p) => {
    const li = document.createElement("li");
    li.textContent = baseName(p);
    li.title = p;
    if (p === currentPath) li.classList.add("active");
    li.addEventListener("click", () => openFile(p));
    ul.appendChild(li);
  });
}

// ---------- Directory tree ----------
async function refreshDirTree(dirPath) {
  const container = document.getElementById("file-tree");
  container.innerHTML = "";
  if (!dirPath) {
    container.innerHTML = `<div class="tree-hint">${t("treeHintFile")}</div>`;
    return;
  }
  const { parent, entries } = await window.api.readDir(dirPath).catch(
    () => ({ parent: null, entries: [] }));
  const addItem = (label, icon, onClick, cls) => {
    const div = document.createElement("div");
    div.className = "tree-item" + (cls ? " " + cls : "");
    const iconEl = document.createElement("span");
    iconEl.className = "tree-icon";
    iconEl.textContent = icon;
    const labelEl = document.createElement("span");
    labelEl.textContent = label;
    labelEl.style.overflow = "hidden";
    labelEl.style.textOverflow = "ellipsis";
    div.appendChild(iconEl);
    div.appendChild(labelEl);
    if (onClick) div.addEventListener("click", onClick);
    container.appendChild(div);
    return div;
  };
  if (parent) addItem(t("parentDir"), "⬆️", () => refreshDirTree(parent), "dir");
  if (!entries.length) {
    container.insertAdjacentHTML("beforeend", `<div class="tree-hint">${t("noMdHere")}</div>`);
  }
  entries.forEach((e) => {
    if (e.isDir) {
      addItem(e.name, "📁", () => refreshDirTree(e.path), "dir");
    } else {
      const item = addItem(e.name, "📄", () => openFile(e.path));
      if (e.path === currentPath) item.classList.add("active");
    }
  });
}

// ---------- Open / new window ----------
async function openViaDialog() {
  const picked = await window.api.openDialog().catch(() => null);
  if (picked) openFile(picked);
}
document.getElementById("btn-open").addEventListener("click", openViaDialog);
document.getElementById("btn-new-window").addEventListener("click", () => window.api.newWindow());

window.api.onMenuAction((action) => {
  if (action === "open-file-dialog") openViaDialog();
  else if (action === "find") showSearch();
});

// ---------- Drag & drop ----------
document.addEventListener("dragover", (e) => {
  e.preventDefault();
  document.body.classList.add("drag-over");
});
document.addEventListener("dragleave", (e) => {
  if (!document.body.contains(e.relatedTarget)) document.body.classList.remove("drag-over");
});
document.addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("drag-over");
  const files = Array.from(e.dataTransfer.files || []);
  const mdFile = files.find((f) => /\.(md|markdown|txt)$/i.test(f.name));
  if (!mdFile) return;
  const p = window.api.getPathForFile(mdFile);
  if (p) openFile(p);
});

// ---------- Content link clicks ----------
document.getElementById("content").addEventListener("click", async (e) => {
  const a = e.target.closest("a[href]");
  if (!a) return;
  const href = a.getAttribute("href");
  if (!href) return;
  if (href.startsWith("#")) {
    e.preventDefault();
    const target = document.getElementById(decodeURIComponent(href.slice(1)));
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  e.preventDefault();
  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
    window.api.openExternal(href);
  } else if (currentPath && /\.(md|markdown|txt)(#.*)?$/i.test(href)) {
    const resolved = await window.api.resolveRelative(currentPath, href).catch(() => null);
    if (resolved) openFile(resolved);
  }
});

// ---------- In-page search (Ctrl+F) ----------
const searchBar = document.getElementById("search-bar");
const searchInput = document.getElementById("search-input");
const searchCount = document.getElementById("search-count");
let searchHits = [];
let searchIndex = -1;

function clearSearchMarks() {
  document.querySelectorAll("#md-viewer-content mark.search-hit").forEach((mark) => {
    mark.replaceWith(document.createTextNode(mark.textContent));
  });
  const root = document.getElementById("md-viewer-content");
  if (root) root.normalize();
  searchHits = [];
  searchIndex = -1;
}

function runSearch(jump = true) {
  clearSearchMarks();
  const query = searchInput.value.trim();
  const root = document.getElementById("md-viewer-content");
  if (!query || !root) {
    searchCount.textContent = query ? "0 / 0" : "";
    return;
  }
  const lowerQuery = query.toLowerCase();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement.closest("script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  textNodes.forEach((node) => {
    const text = node.nodeValue;
    const lower = text.toLowerCase();
    let from = 0;
    let idx = lower.indexOf(lowerQuery, from);
    if (idx < 0) return;
    const frag = document.createDocumentFragment();
    while (idx >= 0) {
      frag.appendChild(document.createTextNode(text.slice(from, idx)));
      const mark = document.createElement("mark");
      mark.className = "search-hit";
      mark.textContent = text.slice(idx, idx + query.length);
      frag.appendChild(mark);
      searchHits.push(mark);
      from = idx + query.length;
      idx = lower.indexOf(lowerQuery, from);
    }
    frag.appendChild(document.createTextNode(text.slice(from)));
    node.replaceWith(frag);
  });
  if (searchHits.length && jump) gotoHit(0);
  else updateSearchCount();
}

function updateSearchCount() {
  searchCount.textContent = searchHits.length
    ? `${searchIndex + 1} / ${searchHits.length}`
    : (searchInput.value.trim() ? "0 / 0" : "");
}

function gotoHit(i) {
  if (!searchHits.length) { updateSearchCount(); return; }
  searchIndex = ((i % searchHits.length) + searchHits.length) % searchHits.length;
  searchHits.forEach((m, j) => m.classList.toggle("current", j === searchIndex));
  searchHits[searchIndex].scrollIntoView({ behavior: "smooth", block: "center" });
  updateSearchCount();
}

function showSearch() {
  searchBar.hidden = false;
  searchInput.focus();
  searchInput.select();
  if (searchInput.value.trim()) runSearch(false);
}
function hideSearch() {
  searchBar.hidden = true;
  clearSearchMarks();
  searchCount.textContent = "";
}

searchInput.addEventListener("input", () => runSearch(true));
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); gotoHit(searchIndex + (e.shiftKey ? -1 : 1)); }
  else if (e.key === "Escape") { e.preventDefault(); hideSearch(); }
});
document.getElementById("search-next").addEventListener("click", () => gotoHit(searchIndex + 1));
document.getElementById("search-prev").addEventListener("click", () => gotoHit(searchIndex - 1));
document.getElementById("search-close").addEventListener("click", hideSearch);

// ---------- Keyboard shortcuts (menu also provides Ctrl+O/N/F) ----------
document.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "f") { e.preventDefault(); showSearch(); }
  else if (e.key === "Escape" && !searchBar.hidden) hideSearch();
});

// ---------- Initial load ----------
window.api.onOpenFile((p) => openFile(p));

(async () => {
  let theme = null;
  try {
    const settings = await window.api.getSettings();
    theme = settings.theme;
  } catch { /* fall through */ }
  if (!theme) {
    try { theme = localStorage.getItem(THEME_KEY); } catch { /* ignore */ }
  }
  applyTheme(theme || "dark", false);

  const recent = await window.api.listRecent().catch(() => []);
  refreshRecent();
  // No hardcoded path: show the most recent file's directory, else a hint.
  refreshDirTree(recent.length ? dirName(recent[0]) : null);
})();
