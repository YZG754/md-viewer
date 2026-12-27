// ---------- v1.3: translation (selection + whole document) ----------
// Providers: OpenAI-compatible LLM / DeepL / Baidu / Youdao / Google.
// Keys live only in local userData settings (main process); never in the repo.
let trSettings = { provider: "", target: "en" };
let bilingual = null; // { original, translated } while showing side-by-side

function trConfigured() { return !!(trSettings && trSettings.provider); }

async function loadTrSettings() {
  const s = await window.api.getSettings().catch(() => null);
  if (s && s.translate) trSettings = { ...trSettings, ...s.translate };
  const provider = document.getElementById("tr-provider");
  provider.value = trSettings.provider || "";
  document.getElementById("tr-target").value = trSettings.target || "en";
  const fill = (id, v) => { document.getElementById(id).value = v || ""; };
  fill("tr-openai-url", trSettings.openaiUrl);
  fill("tr-openai-key", trSettings.openaiKey);
  fill("tr-openai-model", trSettings.openaiModel);
  fill("tr-deepl-key", trSettings.deeplKey);
  document.getElementById("tr-deepl-plan").value = trSettings.deeplPlan || "auto";
  fill("tr-baidu-id", trSettings.baiduId);
  fill("tr-baidu-secret", trSettings.baiduSecret);
  fill("tr-youdao-id", trSettings.youdaoId);
  fill("tr-youdao-secret", trSettings.youdaoSecret);
  fill("tr-google-key", trSettings.googleKey);
  syncTrFields();
}
function syncTrFields() {
  const p = document.getElementById("tr-provider").value;
  ["openai", "deepl", "baidu", "youdao", "google"].forEach((name) => {
    document.getElementById("tr-fields-" + name).hidden = p !== name;
  });
}
async function saveTrSettings() {
  const val = (id) => document.getElementById(id).value.trim();
  trSettings = {
    provider: document.getElementById("tr-provider").value,
    target: document.getElementById("tr-target").value,
    openaiUrl: val("tr-openai-url"), openaiKey: val("tr-openai-key"), openaiModel: val("tr-openai-model"),
    deeplKey: val("tr-deepl-key"), deeplPlan: document.getElementById("tr-deepl-plan").value,
    baiduId: val("tr-baidu-id"), baiduSecret: val("tr-baidu-secret"),
    youdaoId: val("tr-youdao-id"), youdaoSecret: val("tr-youdao-secret"),
    googleKey: val("tr-google-key"),
  };
  await window.api.setTranslateSettings(trSettings).catch(() => {});
  syncTrFields();
}
["tr-provider", "tr-target", "tr-deepl-plan"].forEach((id) =>
  document.getElementById(id).addEventListener("change", saveTrSettings));
["tr-openai-url", "tr-openai-key", "tr-openai-model", "tr-deepl-key", "tr-baidu-id",
 "tr-baidu-secret", "tr-youdao-id", "tr-youdao-secret", "tr-google-key"].forEach((id) =>
  document.getElementById(id).addEventListener("change", saveTrSettings));

// Protect code fences, inline code, images and link targets with placeholders
// so only prose gets translated.
function protectMarkdown(text) {
  const stash = [];
  const keep = (m) => { stash.push(m); return `⟦${stash.length - 1}⟧`; };
  let out = String(text)
    .replace(/```[\s\S]*?```/g, keep)
    .replace(/~~~[\s\S]*?~~~/g, keep)
    .replace(/`[^`\n]+`/g, keep)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, keep)
    .replace(/(\[[^\]]*\])\([^)]*\)/g, (_m, label) => label + keep(_m.slice(label.length)))
    .replace(/https?:\/\/[^\s)]+/g, keep);
  return { text: out, stash };
}
function restoreMarkdown(text, stash) {
  return String(text).replace(/⟦(\d+)⟧/g, (_m, i) => stash[Number(i)] !== undefined ? stash[Number(i)] : _m);
}
// Split into chunks under a char budget, preferring paragraph boundaries.
function segmentText(text, budget = 1500) {
  const paras = String(text).split(/\n{2,}/);
  const chunks = [];
  let cur = "";
  const push = () => { if (cur) { chunks.push(cur); cur = ""; } };
  for (const para of paras) {
    if (para.length > budget) {
      push();
      for (let i = 0; i < para.length; i += budget) chunks.push(para.slice(i, i + budget));
      continue;
    }
    if (cur && cur.length + para.length + 2 > budget) push();
    cur = cur ? cur + "\n\n" + para : para;
  }
  push();
  return chunks.length ? chunks : [""];
}

async function translateChunked(text, onProgress) {
  const { text: protectedText, stash } = protectMarkdown(text);
  const chunks = segmentText(protectedText);
  const out = [];
  for (let i = 0; i < chunks.length; i++) {
    if (onProgress) onProgress(i, chunks.length);
    if (!chunks[i].trim()) { out.push(chunks[i]); continue; }
    const r = await window.api.translate(chunks[i], trSettings.target);
    if (!r || !r.ok) throw new Error((r && r.error) || "translation failed");
    out.push(r.text);
  }
  if (onProgress) onProgress(chunks.length, chunks.length);
  return restoreMarkdown(out.join("\n\n"), stash);
}

async function ensureConfigured() {
  await document.getElementById("tr-fetch-models").addEventListener("click", async () => {
  const btn = document.getElementById("tr-fetch-models");
  const status = document.getElementById("tr-models-status");
  const list = document.getElementById("tr-model-list");
  btn.disabled = true;
  status.hidden = false;
  status.textContent = t("trFetchingModels");
  try {
    const r = await window.api.listModels({
      openaiUrl: document.getElementById("tr-openai-url").value.trim(),
      openaiKey: document.getElementById("tr-openai-key").value.trim(),
    });
    if (!r || !r.ok) throw new Error((r && r.error) || "request failed");
    const models = r.models || [];
    if (!models.length) {
      list.hidden = true;
      status.textContent = t("trModelsEmpty");
      return;
    }
    list.innerHTML = "";
    models.forEach((id) => {
      const opt = document.createElement("option");
      opt.value = id; opt.textContent = id;
      list.appendChild(opt);
    });
    const cur = document.getElementById("tr-openai-model").value.trim();
    if (models.includes(cur)) list.value = cur;
    list.hidden = false;
    status.textContent = t("trModelsCount", { n: models.length });
  } catch (err) {
    list.hidden = true;
    status.textContent = t("trModelsFailed", { msg: err.message || err });
  } finally {
    btn.disabled = false;
  }
});
document.getElementById("tr-model-list").addEventListener("change", (e) => {
  document.getElementById("tr-openai-model").value = e.target.value;
  saveTrSettings();
});
loadTrSettings();
  if (trConfigured()) return true;
  const go = await showModal(t("trMenuTitle"), t("trNotConfigured"), [
    { label: t("trGoSettings"), value: true, primary: true },
    { label: t("cancel"), value: false },
  ]);
  if (go) document.getElementById("settings-panel").hidden = false;
  return false;
}

function currentSelectionText() {
  if (editing) {
    const s = editorEl.selectionStart, e = editorEl.selectionEnd;
    if (e > s) return { text: editorEl.value.slice(s, e), inEditor: true, start: s, end: e };
  }
  const sel = window.getSelection();
  const text = sel ? sel.toString().trim() : "";
  return text ? { text, inEditor: false } : null;
}

async function translateSelection() {
  if (!(await ensureConfigured())) return;
  const sel = currentSelectionText();
  if (!sel) { showNotice(t("trNoSelection")); return; }
  showNotice(t("trTranslating", { done: 0, total: 1 }));
  try {
    const translated = await translateChunked(sel.text, (d, total) =>
      showNotice(t("trTranslating", { done: d, total })));
    document.getElementById("notice-bar").hidden = true;
    const actions = [
      { label: t("trCopy"), value: "copy", primary: true },
    ];
    if (sel.inEditor) actions.push({ label: t("trReplaceSel"), value: "replace" });
    actions.push({ label: t("close"), value: "close" });
    const choice = await showModal(t("trSelTitle"),
      `<div class="tr-result">${translated.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</div>`,
      actions);
    if (choice === "copy") { try { await navigator.clipboard.writeText(translated); } catch { /* ignore */ } }
    if (choice === "replace" && sel.inEditor) {
      editorEl.setRangeText(translated, sel.start, sel.end);
      editorEl.dispatchEvent(new Event("input"));
    }
  } catch (err) {
    showNotice(t("trFailed", { msg: err.message || err }));
  }
}

async function translateWhole() {
  if (!(await ensureConfigured())) return;
  const original = editorEl.value || savedContent;
  if (!original.trim()) { showNotice(t("trNoSelection")); return; }
  showNotice(t("trTranslating", { done: 0, total: 1 }));
  try {
    const translated = await translateChunked(original, (d, total) =>
      showNotice(t("trTranslating", { done: d, total })));
    bilingual = { original, translated };
    await renderBilingual();
    showNotice(t("trDone"), [
      { label: t("trSaveAs"), fn: saveTranslated },
      { label: t("trShowOriginal"), fn: async () => { bilingual = null; await renderMarkdown(original, currentPath); } },
    ]);
  } catch (err) {
    showNotice(t("trFailed", { msg: err.message || err }));
  }
}

async function renderBilingual() {
  if (!bilingual) return;
  const origParas = bilingual.original.split(/\n{2,}/);
  const tranParas = bilingual.translated.split(/\n{2,}/);
  const rows = [];
  const n = Math.max(origParas.length, tranParas.length);
  for (let i = 0; i < n; i++) {
    rows.push(`<div class="bilingual-row"><div class="bilingual-cell">${marked.parse(origParas[i] || "", { gfm: true, breaks: true })}</div>` +
      `<div class="bilingual-cell">${marked.parse(tranParas[i] || "", { gfm: true, breaks: true })}</div></div>`);
  }
  const contentEl = document.getElementById("content");
  contentEl.innerHTML = `<div id="md-viewer-content" class="bilingual">${rows.join("")}</div>`;
  buildToc(contentEl);
}

async function saveTranslated() {
  if (!bilingual) return;
  const base = currentPath ? baseName(currentPath).replace(/\.(md|markdown|txt)$/i, "") : t("untitled");
  const picked = await window.api.saveDialog(`${base}.${trSettings.target}.md`).catch(() => null);
  if (!picked) return;
  await window.api.saveFile(picked, bilingual.translated);
  showNotice(t("exportedHtml", { path: picked }).replace("HTML", "MD"));
}

document.getElementById("btn-translate").addEventListener("click", async () => {
  const sel = currentSelectionText();
  const choice = await showModal(t("trMenuTitle"), "", [
    ...(sel ? [{ label: t("trSelection"), value: "sel", primary: true }] : []),
    { label: t("trWhole"), value: "whole", primary: !sel },
    { label: t("cancel"), value: "cancel" },
  ]);
  if (choice === "sel") translateSelection();
  else if (choice === "whole") translateWhole();
});

document.getElementById("tr-fetch-models").addEventListener("click", async () => {
  const btn = document.getElementById("tr-fetch-models");
  const status = document.getElementById("tr-models-status");
  const list = document.getElementById("tr-model-list");
  btn.disabled = true;
  status.hidden = false;
  status.textContent = t("trFetchingModels");
  try {
    const r = await window.api.listModels({
      openaiUrl: document.getElementById("tr-openai-url").value.trim(),
      openaiKey: document.getElementById("tr-openai-key").value.trim(),
    });
    if (!r || !r.ok) throw new Error((r && r.error) || "request failed");
    const models = r.models || [];
    if (!models.length) {
      list.hidden = true;
      status.textContent = t("trModelsEmpty");
      return;
    }
    list.innerHTML = "";
    models.forEach((id) => {
      const opt = document.createElement("option");
      opt.value = id; opt.textContent = id;
      list.appendChild(opt);
    });
    const cur = document.getElementById("tr-openai-model").value.trim();
    if (models.includes(cur)) list.value = cur;
    list.hidden = false;
    status.textContent = t("trModelsCount", { n: models.length });
  } catch (err) {
    list.hidden = true;
    status.textContent = t("trModelsFailed", { msg: err.message || err });
  } finally {
    btn.disabled = false;
  }
});
document.getElementById("tr-model-list").addEventListener("change", (e) => {
  document.getElementById("tr-openai-model").value = e.target.value;
  saveTrSettings();
});
loadTrSettings();
window.__trTest = { protectMarkdown, restoreMarkdown, segmentText };
