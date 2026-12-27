# MD 查看器

<img src="build/icon.png" width="96" alt="MD 查看器图标">

一个简洁的 Windows Markdown 查看 / 编辑工具，基于 Electron。外壳做减法、正文做加法：界面克制，阅读排版下功夫，编辑顺手。阅读与编辑全部离线可用；只有你主动使用翻译时才会联网请求你自己配置的翻译服务。

![阅读界面](docs/preview.png)

![编辑分屏](docs/preview-edit.png)

## 功能

### 查看
- 打开 `.md` / `.markdown` / `.txt`：按钮、Ctrl+O、拖入窗口、双击文件、资源管理器右键均可
- 多标签页：窗口内多开文件（中键关闭、Ctrl+W 关标签、Ctrl+Tab 切换、未保存 ● 标记），与多窗口并存（Ctrl+Shift+N 新窗口；双击第二个文件开新窗）
- 中英双语界面：设置里切换，默认跟随系统语言
- 自定义标题栏：图标 + 当前文件名与标签栏合并一行，底色跟随主题，可拖动窗口、双击最大化/还原
- 图片点击放大：滚轮缩放、拖动、Esc 关闭
- 左侧最近打开（失效文件自动标灰）+ 文件树（打开文件夹、展开子目录、返回上级）
- 右侧目录 TOC，滚动高亮；标题重复自动去重
- 暗夜（默认）/ 浅色 / 护眼三套主题，选择会记住，重开生效
- 自定义查看样式：字号、行高、正文宽度、字体（系统 / 微软雅黑 / 宋体 / 楷体 / 等宽），实时生效、持久保存、可一键恢复默认
- 专注模式（F9）：隐藏侧栏与目录，只留正文
- 记住窗口大小位置、上次打开的文件与滚动位置，重开恢复
- 文件在外部被修改时自动刷新（保留滚动位置）；编辑中则提示，不覆盖你的修改
- 页内查找 Ctrl+F，高亮 + 上一个 / 下一个

### 渲染
- GFM：表格、任务列表、删除线等
- 代码高亮（highlight.js）+ 代码块行号、语言标签与一键复制；标题锚点悬停可复制链接
- 表格斑马纹与表头吸顶、图片圆角轻阴影
- Mermaid 图表、KaTeX 数学公式（`$...$` / `$$...$$`），本地库离线渲染
- 相对路径图片正常显示；外链用系统浏览器打开，不会把窗口带走
- HTML 清洗（DOMPurify），打开陌生 md 不怕脚本注入

### 编辑
- Ctrl+E 进入分屏编辑：CodeMirror 6 内核，Markdown 语法高亮、括号匹配，右侧实时预览、滚动同步（分隔条可拖动调整两边宽度、双击恢复一半；分隔条上的锁可解锁为两边独立滚动）
- 行号、当前行高亮、等宽字体、状态栏（行列 / 行数 / 字数）
- Tab 缩进 / Shift+Tab 反缩进；括号引号自动补全；撤销重做正常
- 工具栏：加粗、斜体、删除线、H1–H3、引用、代码块、链接、图片、表格、任务列表、分割线
- 粘贴或拖入图片自动存到文档同目录 `assets/` 并插入相对路径
- 查找替换（Ctrl+H），支持全部替换
- Ctrl+S 保存、Ctrl+Shift+S 另存为、Ctrl+N 新建文档；未保存有 ● 标记，关窗口 / 换文件会提示
- 草稿自动备份：未保存内容定时存本地，崩溃或误关后重开提示恢复
- 导出 HTML（带当前样式）、导出 PDF

### 翻译（自备 Key）
- 点翻译先选「翻译为」的语言（记住上次选择）；整篇翻译后只显示译文，顶部可切「显示原文 / 显示译文 / 原文译文对照」，译文可另存为新 .md；选中文本翻译可复制 / 替换选中
- 翻译结果本地缓存：同文件、同内容、同语言、同服务再次翻译直接显示缓存不发请求，原文改了自动重译，也可点「重新翻译」强制刷新；设置里可清翻译缓存（自动限量保留最近 50 条）
- 大模型 API 默认预填 DeepSeek 接口地址与 deepseek-chat 模型（已保存配置不覆盖）；「获取模型列表」成功后自动填入第一个模型，已选且在列表中的不覆盖
- 五种接法，设置里选：大模型 API（OpenAI 兼容，接口地址 / Key / 模型名自填，DeepSeek、Agnes 等可用）、DeepL（Key 自填，免费/付费域名自动判断）、百度翻译（AppID + 密钥）、有道翻译（应用ID + 应用密钥，v3 签名）、Google Cloud Translation（API Key 自填；需自备 Google Cloud API Key，国内网络可能连不上，报错会如实显示）
- 目标语言可选中文 / 英文 / 日语 / 韩语 / 法语 / 德语 / 西班牙语 / 俄语
- 所有 Key 只保存在本机 `%APPDATA%\md-viewer\settings.json`，绝不内置、不会写进仓库；请求失败、限流或额度错误会把服务商返回的错误如实显示
- 离线小模型（可选下载）：翻译服务选「离线小模型」，在设置里下载中英互译模型（约 246MB，存本机 userData，不进安装包；支持断点续传、镜像兜底、删除释放空间），之后中英互译完全离线、不需 Key；未配置翻译时点翻译也会弹窗提供「下载离线模型」按钮，下完自动切换并继续翻译
- 离线模型致谢：OPUS-MT 模型由 Helsinki-NLP 发布（CC-BY 4.0），ONNX 版由 Xenova 提供（Xenova/opus-mt-zh-en、Xenova/opus-mt-en-zh），本地推理用 transformers.js（Apache-2.0）+ ONNX Runtime Web

## 安装

到 [Releases](https://github.com/bilibili-YZG/md-viewer/releases) 页下载最新安装包 `MDViewer-Setup-1.3.5.exe`，双击运行。已装旧版可直接覆盖更新（安装路径默认填旧目录、不用先卸载），设置、最近列表与翻译配置保留。

- 安装向导可**自定义安装路径**
- 安装时可勾选（均可取消）：
  - 「设为 .md / .markdown 默认打开方式」
  - 「添加资源管理器右键菜单『用 MD 查看器打开』」
- 注意：Windows 10/11 对默认应用有系统保护，勾选注册关联后，系统可能仍需你在「设置 → 应用 → 默认应用」里确认一次，才能真正成为默认。右键菜单不受此影响。
- 安装包未做代码签名，Windows SmartScreen 可能提示「已保护你的电脑」：点「更多信息」→「仍要运行」即可。
- 设置与最近列表存在 `%APPDATA%\md-viewer\settings.json`，卸载不影响你的文档。

## 快捷键

| 快捷键 | 作用 |
|---|---|
| Ctrl+O | 打开文件 |
| Ctrl+N | 新建文档 |
| Ctrl+Shift+N | 新窗口 |
| Ctrl+S / Ctrl+Shift+S | 保存 / 另存为 |
| Ctrl+E | 编辑 / 预览切换 |
| Ctrl+F | 页内查找 |
| Ctrl+H | 查找替换（编辑时） |
| Ctrl+B / Ctrl+I | 加粗 / 斜体（编辑时） |
| Ctrl+K | 插入链接（编辑时） |
| Tab / Shift+Tab | 缩进 / 反缩进（编辑时） |
| Ctrl+W | 关闭标签 |
| Ctrl+Tab | 切换标签 |
| Ctrl+, | 查看样式设置 |
| F9 | 专注模式 |
| ? | 快捷键一览 |
| Esc | 关闭查找 / 面板 |

## 从源码运行与打包

```bash
npm install
npm start          # 本地运行
npm run pack:win   # 打包 Windows NSIS 安装包（输出到 ../release）
```

技术栈：Electron、marked、DOMPurify、highlight.js、CodeMirror 6、Mermaid、KaTeX，第三方库以 vendor 形式随源码提供，离线可用。离线翻译运行时（transformers.js 打包 + ONNX Runtime Web wasm）只随安装包发布、不进仓库（避免大文件与密钥扫描误报）；自行构建时执行 `npm i -D @huggingface/transformers esbuild` 后 `npx esbuild offline-entry.js --bundle --format=iife --global-name=TransformersJS --outfile=vendor/transformers.bundle.js --minify`，再把 `node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{mjs,wasm}` 复制到 `vendor/`。安装包经 electron-builder NSIS 打包，asar 开启，语言包只保留中文与英文以瘦身。

## 后续计划（路线图）

- 自动更新
- 跨文件全文搜索
- 导出长图
- 便携版（免安装）
- 腾讯翻译等更多翻译预设
- 代码签名（消除 SmartScreen 提示）

## 许可证

MIT
