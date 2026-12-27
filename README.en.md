# MD Viewer

<img src="build/icon.png" width="96" alt="MD Viewer icon">

A clean Windows Markdown viewer / editor built with Electron. Minimal chrome, refined reading typography, comfortable editing. Reading and editing work fully offline; the network is used only when you explicitly translate with a service you configured yourself.

![Reading](docs/preview.png)

![Split editing](docs/preview-edit.png)

## Features

### Viewing
- Open `.md` / `.markdown` / `.txt`: button, Ctrl+O, drag & drop, double-click, Explorer context menu
- Tabs: multiple files per window (middle-click close, Ctrl+W, Ctrl+Tab, unsaved ● marker), alongside multiple windows (Ctrl+Shift+N)
- Bilingual UI (Simplified Chinese / English), switchable in Settings, follows system language by default
- Click images to zoom (wheel, drag, Esc)
- Recent files (missing ones greyed out) + file tree (open folder, expand subfolders)
- Outline (TOC) with scroll highlight and duplicate-heading dedup
- Dark (default) / Light / Sepia themes, remembered across restarts
- Custom reading style: font size, line height, content width, font family; persisted, one-click reset
- Focus mode (F9); remembers window bounds, last file and scroll position
- Auto-refresh on external changes; in-page find (Ctrl+F)

### Rendering
- GFM tables, task lists, strikethrough
- Code highlighting with line numbers, language label and copy button; heading anchor copy
- Mermaid diagrams and KaTeX math, rendered offline from vendored libraries
- Relative images; external links open in the system browser; DOMPurify sanitization

### Editing
- Ctrl+E split editing with CodeMirror 6: Markdown syntax highlighting, bracket matching, live preview with scroll sync (drag the divider to resize panes, double-click to reset; the lock on the divider unlocks independent scrolling)
- Line numbers, active-line highlight, status bar (line/col, lines, chars)
- Tab indent, auto-pairing brackets/quotes, undo/redo
- Toolbar: bold, italic, strikethrough, H1–H3, quote, code block, link, image, table, task list, rule
- Paste/drop images into `assets/` with relative paths; find & replace (Ctrl+H)
- Ctrl+S save, Ctrl+Shift+S save as, Ctrl+N new document; unsaved markers and close prompts
- Draft auto-backup with recovery prompt; export HTML / PDF

### Translation (bring your own key)
- Translate selection (copy / replace) or the whole document (chunked with progress; code blocks, links and image paths are left untouched; side-by-side original/translation; save translation as a new .md)
- Five providers, chosen in Settings: OpenAI-compatible LLM API (base URL / key / model, e.g. DeepSeek, Agnes), DeepL (free/pro endpoint auto-detected), Baidu Translate (AppID + secret), Youdao Translate (app ID + secret, v3 signature), Google Cloud Translation (API key; requires your own Google Cloud API key and may be unreachable from mainland China — errors are shown as returned)
- Target languages: Chinese, English, Japanese, Korean, French, German, Spanish, Russian
- Keys are stored only in local `%APPDATA%\md-viewer\settings.json`, never built in and never committed; provider errors (rate limits, quota, bad keys) are shown verbatim

## Install

Download `MDViewer-Setup-1.3.3.exe` from [Releases](https://github.com/bilibili-YZG/md-viewer/releases) and run it. Existing installs can upgrade in place (the old folder is pre-filled, no uninstall needed); settings, recents and translation config are kept.

- Custom install directory; optional checkboxes for default .md/.markdown app and Explorer context menu
- Windows 10/11 may still ask you to confirm the default app once in Settings
- The installer is unsigned; SmartScreen may warn — choose "More info" → "Run anyway"
- Settings live in `%APPDATA%\md-viewer\settings.json`

## Shortcuts

Ctrl+O open · Ctrl+N new · Ctrl+Shift+N new window · Ctrl+S / Ctrl+Shift+S save / save as · Ctrl+E edit · Ctrl+F find · Ctrl+H replace · Ctrl+W close tab · Ctrl+Tab switch tab · Ctrl+, settings · F9 focus · ? shortcuts · Esc close

## Build from source

```bash
npm install
npm start
npm run pack:win
```

Stack: Electron, marked, DOMPurify, highlight.js, CodeMirror 6, Mermaid, KaTeX (vendored, offline). NSIS installer, asar enabled, locales trimmed to Chinese/English.

## Roadmap

- Auto-update
- Cross-file full-text search
- Export as long image
- Portable build
- More translation presets (e.g. Tencent)
- Code signing

## License

MIT
