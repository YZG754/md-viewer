// ---------- i18n: zh-CN / en ----------
const I18N = {
  "zh-CN": {
    appName: "MD 查看器", help: "快捷键一览 (?)", settings: "查看样式设置 (Ctrl+,)", theme: "切换主题",
    open: "打开", openTitle: "打开文件 (Ctrl+O)", folder: "目录", folderTitle: "打开文件夹",
    newWindow: "＋ 新窗", newWindowTitle: "新窗口 (Ctrl+Shift+N)", recent: "最近打开", fileTree: "文件树",
    dropHint: "拖入 .md 文件 · Ctrl+O 打开 · Ctrl+E 编辑", noFile: "未打开文件",
    newDoc: "新建", newDocTitle: "新建文档 (Ctrl+N)", edit: "✏️ 编辑", preview: "👁 预览",
    editTitle: "编辑 / 预览切换 (Ctrl+E)", save: "💾 保存", saveTitle: "保存 (Ctrl+S)", focus: "专注模式 (F9)",
    bold: "加粗 (Ctrl+B)", italic: "斜体 (Ctrl+I)", strike: "删除线", h1: "一级标题", h2: "二级标题", h3: "三级标题",
    quote: "引用", codeBlock: "代码块", link: "链接 (Ctrl+K)", insertImage: "插入图片", insertTable: "插入表格",
    taskList: "任务列表", hr: "分割线", replace: "⇄ 替换", replaceTitle: "查找替换 (Ctrl+H)",
    exportHtml: "导出 HTML", exportPdf: "导出 PDF", findPh: "查找", replacePh: "替换为",
    replaceOne: "替换", replaceAll: "全部替换", searchPh: "在本文中查找…", prev: "上一个 (Shift+Enter)", next: "下一个 (Enter)",
    close: "关闭 (Esc)", editorPh: "在这里写 Markdown…",
    placeholder: "拖入或选择一个 Markdown 文件开始查看",
    placeholderHint: "支持 .md / .markdown，点左侧「打开」或按 Ctrl+O；Ctrl+N 新建文档",
    toc: "目录", tocToggle: "显示/隐藏目录", focusExit: "退出专注 (Esc)", viewStyle: "查看样式", language: "语言", langAuto: "跟随系统",
    splitDrag: "拖动调整编辑/预览宽度，双击恢复一半",
    syncLockOn: "滚动同步已锁：两边一起滚，点击解锁", syncLockOff: "滚动同步已解锁：两边独立滚动，点击锁定",
    preset: "主题", dark: "暗夜", light: "浅色", sepia: "护眼", font: "字体",
    fontSystem: "系统默认", fontYahei: "微软雅黑", fontSongti: "宋体", fontKaiti: "楷体", fontMono: "等宽",
    fontSize: "字号", lineHeight: "行高", contentWidth: "正文宽度", resetDefaults: "恢复默认",
    noHeadings: "无标题", openFailed: "打开失败", none: "（暂无）", missingFile: "（文件不存在，点击移除）",
    treeHintFile: "打开一个文件后，这里显示它所在目录", treeHintAny: "打开一个文件或文件夹后，这里显示目录",
    parentDir: "..（上级目录）", noMdHere: "此目录没有 .md 文件",
    shortcuts: "快捷键一览", gotIt: "知道了",
    scOpen: "打开文件", scNew: "新建文档", scNewWindow: "新窗口", scSave: "保存", scSaveAs: "另存为",
    scEdit: "编辑 / 预览切换", scFind: "页内查找", scReplace: "查找替换（编辑时）",
    scBoldItalic: "加粗 / 斜体（编辑时）", scLink: "插入链接（编辑时）", scTab: "缩进 / 反缩进（编辑时）",
    scSettings: "查看样式设置", scFocus: "专注模式", scHelp: "快捷键一览", scEsc: "关闭查找 / 面板",
    scCloseTab: "关闭标签", scSwitchTab: "切换标签",
    savedOk: "已保存 ✓", unsaved: "● 未保存", dirtyTitle: "有未保存的修改", dirtyBody: "当前文档还没保存，怎么办？",
    saveBtn: "保存", discard: "不保存", cancel: "取消",
    draftTitle: "发现未保存草稿", draftBody: "这份文件有一份 {time} 的未保存草稿，恢复吗？",
    restoreDraft: "恢复草稿", dropDraft: "丢弃",
    statusPos: "行 {line}，列 {col}", statusCount: "{lines} 行 · {chars} 字",
    saveFirstTitle: "先保存文档", saveFirstBody: "图片要存到文档同目录的 assets/ 里，请先保存文档。",
    textSample: "文字", codeSample: "代码", tableTitle: "插入表格", tablePick: "选择行列：",
    table33: "3 列 × 3 行", table23: "2 列 × 3 行", table44: "4 列 × 4 行", colN: "列{n}",
    matches: "{n} 处", replacedN: "已替换 {n} 处", untitled: "未命名", untitledFile: "未命名.md",
    untitledPath: "（未保存，Ctrl+S 保存）", untitledSeed: "# 未命名\n\n",
    exportedHtml: "已导出 HTML：{path}", exportedPdf: "已导出 PDF：{path}",
    externalChanged: "文件在外部被修改，你有未保存的编辑。", reloadDiscard: "重新加载（丢弃编辑）", keepMine: "保留我的编辑",
    mermaidFail: "Mermaid 图表渲染失败，请检查语法。", copy: "复制", copied: "已复制",
    copyHeadingLink: "复制标题链接", headingLinkCopied: "已复制标题链接 #{id}",
    newTab: "新建标签", closeTab: "关闭标签", winMinimize: "最小化", winMaximize: "最大化", winRestore: "还原", winClose: "关闭",
  },
  en: {
    appName: "MD Viewer", help: "Keyboard shortcuts (?)", settings: "Reading style (Ctrl+,)", theme: "Switch theme",
    open: "Open", openTitle: "Open file (Ctrl+O)", folder: "Folder", folderTitle: "Open folder",
    newWindow: "＋ Window", newWindowTitle: "New window (Ctrl+Shift+N)", recent: "Recent", fileTree: "Files",
    dropHint: "Drop a .md file · Ctrl+O open · Ctrl+E edit", noFile: "No file open",
    newDoc: "New", newDocTitle: "New document (Ctrl+N)", edit: "✏️ Edit", preview: "👁 Preview",
    editTitle: "Toggle edit / preview (Ctrl+E)", save: "💾 Save", saveTitle: "Save (Ctrl+S)", focus: "Focus mode (F9)",
    bold: "Bold (Ctrl+B)", italic: "Italic (Ctrl+I)", strike: "Strikethrough", h1: "Heading 1", h2: "Heading 2", h3: "Heading 3",
    quote: "Quote", codeBlock: "Code block", link: "Link (Ctrl+K)", insertImage: "Insert image", insertTable: "Insert table",
    taskList: "Task list", hr: "Horizontal rule", replace: "⇄ Replace", replaceTitle: "Find & replace (Ctrl+H)",
    exportHtml: "Export HTML", exportPdf: "Export PDF", findPh: "Find", replacePh: "Replace with",
    replaceOne: "Replace", replaceAll: "Replace all", searchPh: "Find in document…", prev: "Previous (Shift+Enter)", next: "Next (Enter)",
    close: "Close (Esc)", editorPh: "Write Markdown here…",
    placeholder: "Drop or choose a Markdown file to start reading",
    placeholderHint: "Supports .md / .markdown — click Open or press Ctrl+O; Ctrl+N for a new document",
    toc: "Outline", tocToggle: "Show/hide outline", focusExit: "Exit focus (Esc)", viewStyle: "Reading style", language: "Language", langAuto: "System default",
    splitDrag: "Drag to resize editor/preview, double-click to reset to half",
    syncLockOn: "Scroll sync locked: both panes scroll together, click to unlock", syncLockOff: "Scroll sync unlocked: panes scroll independently, click to lock",
    preset: "Theme", dark: "Dark", light: "Light", sepia: "Sepia", font: "Font",
    fontSystem: "System", fontYahei: "Microsoft YaHei", fontSongti: "SimSun", fontKaiti: "KaiTi", fontMono: "Monospace",
    fontSize: "Font size", lineHeight: "Line height", contentWidth: "Content width", resetDefaults: "Reset defaults",
    noHeadings: "No headings", openFailed: "Failed to open", none: "(none)", missingFile: " (file missing, click to remove)",
    treeHintFile: "Open a file to see its folder here", treeHintAny: "Open a file or folder to see it here",
    parentDir: ".. (parent folder)", noMdHere: "No .md files in this folder",
    shortcuts: "Keyboard shortcuts", gotIt: "Got it",
    scOpen: "Open file", scNew: "New document", scNewWindow: "New window", scSave: "Save", scSaveAs: "Save as",
    scEdit: "Toggle edit / preview", scFind: "Find in page", scReplace: "Find & replace (editing)",
    scBoldItalic: "Bold / italic (editing)", scLink: "Insert link (editing)", scTab: "Indent / outdent (editing)",
    scSettings: "Reading style", scFocus: "Focus mode", scHelp: "Keyboard shortcuts", scEsc: "Close find / panel",
    scCloseTab: "Close tab", scSwitchTab: "Switch tab",
    savedOk: "Saved ✓", unsaved: "● Unsaved", dirtyTitle: "Unsaved changes", dirtyBody: "This document has unsaved changes. What now?",
    saveBtn: "Save", discard: "Discard", cancel: "Cancel",
    draftTitle: "Unsaved draft found", draftBody: "This file has an unsaved draft from {time}. Restore it?",
    restoreDraft: "Restore draft", dropDraft: "Discard",
    statusPos: "Line {line}, Col {col}", statusCount: "{lines} lines · {chars} chars",
    saveFirstTitle: "Save the document first", saveFirstBody: "Images are stored in an assets/ folder next to the document. Please save first.",
    textSample: "text", codeSample: "code", tableTitle: "Insert table", tablePick: "Choose size:",
    table33: "3 cols × 3 rows", table23: "2 cols × 3 rows", table44: "4 cols × 4 rows", colN: "Col {n}",
    matches: "{n} matches", replacedN: "Replaced {n}", untitled: "Untitled", untitledFile: "Untitled.md",
    untitledPath: "(unsaved — Ctrl+S to save)", untitledSeed: "# Untitled\n\n",
    exportedHtml: "Exported HTML: {path}", exportedPdf: "Exported PDF: {path}",
    externalChanged: "The file changed on disk and you have unsaved edits.", reloadDiscard: "Reload (discard edits)", keepMine: "Keep my edits",
    mermaidFail: "Mermaid diagram failed to render — check the syntax.", copy: "Copy", copied: "Copied",
    copyHeadingLink: "Copy heading link", headingLinkCopied: "Copied heading link #{id}",
    newTab: "New tab", closeTab: "Close tab", winMinimize: "Minimize", winMaximize: "Maximize", winRestore: "Restore", winClose: "Close",
  },
};
let currentLang = "zh-CN";
function t(key, vars) {
  let s = (I18N[currentLang] && I18N[currentLang][key]) || I18N["zh-CN"][key] || key;
  if (vars) for (const k in vars) s = s.replace("{" + k + "}", vars[k]);
  return s;
}
function applyI18n() {
  document.documentElement.lang = currentLang;
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  const sel = document.getElementById("set-lang");
  if (sel) sel.value = window.__langPref || "auto";
}
function setLang(lang) {
  currentLang = lang === "en" ? "en" : "zh-CN";
  applyI18n();
  if (window.__onLangChange) window.__onLangChange();
}
Object.assign(I18N["zh-CN"], {
  translate: "翻译", translateSettings: "翻译服务", trProvider: "服务类型", trNone: "未配置",
  trOpenAI: "大模型 API（OpenAI 兼容）", trBaidu: "百度翻译", trYoudao: "有道翻译",
  trBaseUrl: "接口地址", trModel: "模型名", trDeeplPlan: "版本", trAuto: "自动判断", trFree: "免费版", trPro: "付费版",
  trSecret: "密钥", trAppId: "应用ID", trAppSecret: "应用密钥", trTarget: "目标语言",
  langZh: "中文", langJa: "日语", langKo: "韩语", langFr: "法语", langDe: "德语", langEs: "西班牙语", langRu: "俄语",
  trKeyNote: "Key 只保存在本机配置里，不会上传到仓库。",
  trSelTitle: "翻译选中文本", trWhole: "整篇翻译", trSelection: "翻译选中", trNotConfigured: "还没配置翻译服务，先去设置里填接口和 Key。",
  trGoSettings: "去设置", trTranslating: "翻译中… {done}/{total}", trFailed: "翻译失败：{msg}",
  trCopy: "复制译文", trReplaceSel: "替换选中", trSaveAs: "译文另存为 .md", trBilingual: "原文/译文对照", trShowOriginal: "显示原文", trShowTranslated: "显示译文", trTranslateTo: "翻译为", trRetranslate: "重新翻译", trOffline: "离线小模型（OPUS-MT）", trOfflineDownload: "下载中英互译模型", trOfflineDelete: "删除模型", trOfflineNote: "模型约 246MB，下载到本机后离线翻译中英互译，不需 Key、不联网。", trOfflineNotDownloaded: "未下载离线模型", trOfflineDownloaded: "已下载（{size}MB）", trOfflineDownloading: "下载中… {percent}%", trOfflineDownloadBtn: "下载离线模型", trGoSettingsApi: "去设置填 API", trOfflineUnsupported: "离线小模型只支持中英互译，请选中文或英语，或改用在线翻译服务。", trOfflineLoading: "正在加载离线模型…", trOfflineFailed: "离线模型下载失败：{msg}", trClearCache: "清除翻译缓存", trCacheCleared: "翻译缓存已清除", trFromCache: "已显示缓存译文（未重新请求）", trStartTranslate: "开始翻译", langEn: "英语",
  trFetchModels: "获取模型列表", trFetchingModels: "获取中…", trModelsEmpty: "接口返回了空列表，可手填模型名。", trModelsFailed: "获取失败：{msg}", trModelsCount: "已获取 {n} 个模型，点下拉选择。", trModelsAutoFilled: "已获取 {n} 个模型，已自动填入 {model}，可下拉改选。", trDone: "整篇翻译完成", trNoSelection: "先选中一段文字，或选择整篇翻译。", trMenuTitle: "翻译",
});
Object.assign(I18N.en, {
  translate: "Translate", translateSettings: "Translation service", trProvider: "Provider", trNone: "Not configured",
  trOpenAI: "LLM API (OpenAI-compatible)", trBaidu: "Baidu Translate", trYoudao: "Youdao Translate",
  trBaseUrl: "Base URL", trModel: "Model", trDeeplPlan: "Plan", trAuto: "Auto-detect", trFree: "Free", trPro: "Pro",
  trSecret: "Secret key", trAppId: "App ID", trAppSecret: "App secret", trTarget: "Target language",
  langZh: "Chinese", langJa: "Japanese", langKo: "Korean", langFr: "French", langDe: "German", langEs: "Spanish", langRu: "Russian",
  trKeyNote: "Keys are stored only in your local config, never in the repo.",
  trSelTitle: "Translate selection", trWhole: "Translate whole document", trSelection: "Translate selection",
  trNotConfigured: "No translation service configured yet. Add an endpoint and key in Settings.",
  trGoSettings: "Open settings", trTranslating: "Translating… {done}/{total}", trFailed: "Translation failed: {msg}",
  trCopy: "Copy translation", trReplaceSel: "Replace selection", trSaveAs: "Save translation as .md",
  trBilingual: "Original / translation", trShowOriginal: "Show original", trShowTranslated: "Show translation", trTranslateTo: "Translate to", trRetranslate: "Re-translate", trOffline: "Offline model (OPUS-MT)", trOfflineDownload: "Download zh/en models", trOfflineDelete: "Delete models", trOfflineNote: "About 246MB. Once downloaded, translates Chinese/English offline — no key, no network.", trOfflineNotDownloaded: "Offline model not downloaded", trOfflineDownloaded: "Downloaded ({size}MB)", trOfflineDownloading: "Downloading… {percent}%", trOfflineDownloadBtn: "Download offline model", trGoSettingsApi: "Open settings to add an API", trOfflineUnsupported: "The offline model only translates Chinese/English. Pick Chinese or English, or use an online provider.", trOfflineLoading: "Loading offline model…", trOfflineFailed: "Offline model download failed: {msg}", trClearCache: "Clear translation cache", trCacheCleared: "Translation cache cleared", trFromCache: "Showing cached translation (no new request)", trStartTranslate: "Translate", langEn: "English",
  trFetchModels: "Fetch model list", trFetchingModels: "Fetching…", trModelsEmpty: "The endpoint returned an empty list; type a model name manually.", trModelsFailed: "Fetch failed: {msg}", trModelsCount: "Fetched {n} models; pick one from the list.", trModelsAutoFilled: "Fetched {n} models; auto-filled {model} — pick another from the list if you like.", trDone: "Document translated", trNoSelection: "Select some text first, or translate the whole document.", trMenuTitle: "Translate",
});
