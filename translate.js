// ---------- v1.3: translation (selection + whole document) ----------
// Providers: OpenAI-compatible LLM / DeepL / Baidu / Youdao / Google.
// Keys live only in local userData settings (main process); never in the repo.
const TR_DEFAULT_OPENAI_URL = "https://api.deepseek.com/v1";
const TR_DEFAULT_OPENAI_MODEL = "deepseek-chat";
let trSettings = { provider: "", target: "en", openaiUrl: TR_DEFAULT_OPENAI_URL, openaiModel: TR_DEFAULT_OPENAI_MODEL };
let bilingual = null; // { original, translated } while showing side-by-side

function trConfigured() { return !!(trSettings && trSettings.provider); }

async function loadTrSettings() {
  const s = await window.api.getSettings().catch(() => null);
  if (s && s.translate) trSettings = { ...trSettings, ...s.translate };
  const provider = document.getElementById("tr-provider");
  provider.value = trSettings.provider || "";
  document.getElementById("tr-target").value = trSettings.target || "en";
  const fill = (id, v) => { document.getElementById(id).value = v || ""; };
  // DeepSeek defaults for fresh/unconfigured installs; saved values win.
  fill("tr-openai-url", trSettings.openaiUrl || TR_DEFAULT_OPENAI_URL);
  fill("tr-openai-key", trSettings.openaiKey);
  fill("tr-openai-model", trSettings.openaiModel || TR_DEFAULT_OPENAI_MODEL);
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
  ["openai", "deepl", "baidu", "youdao", "google", "offline"].forEach((name) => {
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
  const chunks = segmentText(protectedText, trSettings.provider === "offline" ? 500 : 1500);
  const out = [];
  for (let i = 0; i < chunks.length; i++) {
    if (onProgress) onProgress(i, chunks.length);
    if (!chunks[i].trim()) { out.push(chunks[i]); continue; }
    if (trSettings.provider === "offline") {
      out.push(await offlineTranslateChunk(chunks[i]));
    } else {
      const r = await window.api.translate(chunks[i], trSettings.target);
      if (!r || !r.ok) throw new Error((r && r.error) || "translation failed");
      out.push(r.text);
    }
  }
  if (onProgress) onProgress(chunks.length, chunks.length);
  return restoreMarkdown(out.join("\n\n"), stash);
}

// Auto-fill rule: keep the current model if it is in the fetched list,
// otherwise fill the first model (covers empty / stale values).
function chooseFetchedModel(models, current) {
  if (!models || !models.length) return current || "";
  return models.includes(current) ? current : models[0];
}
document.getElementById("tr-fetch-models").addEventListener("click", async () => {
  const btn = document.getElementById("tr-fetch-models");
  const status = document.getElementById("tr-models-status");
  const list = document.getElementById("tr-model-list");
  btn.disabled = true;
  btn.classList.add("loading");
  const btnLabel = btn.textContent;
  btn.textContent = t("trFetchingModels");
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
    const modelInput = document.getElementById("tr-openai-model");
    const cur = modelInput.value.trim();
    const chosen = chooseFetchedModel(models, cur);
    modelInput.value = chosen;
    list.value = chosen;
    list.hidden = false;
    await saveTrSettings(); // persist auto-filled / kept model
    status.textContent = chosen !== cur
      ? t("trModelsAutoFilled", { n: models.length, model: chosen })
      : t("trModelsCount", { n: models.length });
  } catch (err) {
    list.hidden = true;
    status.textContent = t("trModelsFailed", { msg: err.message || err });
  } finally {
    btn.disabled = false;
    btn.classList.remove("loading");
    btn.textContent = btnLabel;
  }
});
document.getElementById("tr-model-list").addEventListener("change", (e) => {
  document.getElementById("tr-openai-model").value = e.target.value;
  saveTrSettings();
});
loadTrSettings();

// Translation cache: same path + content + target + provider hits locally,
// no new request. Editing the source changes the hash, so it re-translates.
function trCacheReq(text) {
  return { path: currentPath || "", text, target: trSettings.target, provider: trSettings.provider };
}
async function trCacheGet(text) {
  try { const r = await window.api.translateCacheGet(trCacheReq(text)); return r && r.translated; }
  catch { return null; }
}
async function trCacheSet(text, translated) {
  try { await window.api.translateCacheSet({ ...trCacheReq(text), translated }); } catch { /* ignore */ }
}
document.getElementById("tr-clear-cache").addEventListener("click", async () => {
  try { await window.api.translateCacheClear(); } catch { /* ignore */ }
  showNotice(t("trCacheCleared"));
  setTimeout(() => { document.getElementById("notice-bar").hidden = true; }, 1600);
});
// ---------- Offline OPUS-MT model (optional download, local inference) ----------
function offlineDirection(target) {
  return target === "en" ? "zh-en" : target === "zh" ? "en-zh" : null;
}
async function updateOfflineStatus() {
  const el = document.getElementById("offline-model-status");
  if (!el || !window.api.offlineModelStatus) return null;
  const st = await window.api.offlineModelStatus().catch(() => null);
  if (!st) return null;
  const fmt = (d) => st[d].downloaded
    ? t("trOfflineDownloaded", { size: Math.round(st[d].size / 1048576) })
    : t("trOfflineNotDownloaded");
  el.textContent = `zh→en: ${fmt("zh-en")} · en→zh: ${fmt("en-zh")}`;
  return st;
}
let offlineDownloading = false;
async function downloadOfflineModel(direction) {
  if (offlineDownloading) return false;
  offlineDownloading = true;
  const wrap = document.getElementById("offline-progress-wrap");
  const bar = document.getElementById("offline-progress-bar");
  wrap.hidden = false; bar.style.width = "0%";
  showNotice(t("trOfflineDownloading", { percent: 0 }));
  try {
    const r = await window.api.offlineModelDownload(direction);
    if (!r || !r.ok) throw new Error((r && r.error) || "download failed");
    await updateOfflineStatus();
    return true;
  } catch (err) {
    showNotice(t("trOfflineFailed", { msg: err.message || err }));
    return false;
  } finally {
    offlineDownloading = false;
    wrap.hidden = true;
  }
}
if (window.api.onOfflineModelProgress) {
  window.api.onOfflineModelProgress((p) => {
    const wrap = document.getElementById("offline-progress-wrap");
    const bar = document.getElementById("offline-progress-bar");
    wrap.hidden = false;
    bar.style.width = p.percent + "%";
    showNotice(t("trOfflineDownloading", { percent: p.percent }));
  });
}
document.getElementById("btn-offline-download").addEventListener("click", () => downloadOfflineModel("both"));
document.getElementById("btn-offline-delete").addEventListener("click", async () => {
  await window.api.offlineModelDelete().catch(() => {});
  offlinePipes = {};
  updateOfflineStatus();
});
updateOfflineStatus();
let offlinePipes = {};
async function offlinePipe(direction) {
  if (offlinePipes[direction]) return offlinePipes[direction];
  showNotice(t("trOfflineLoading"));
  const tf = window.OfflineTF;
  tf.env.allowRemoteModels = false;
  tf.env.allowLocalModels = true;
  tf.env.localModelPath = "mdmodel://models/";
  const vendorUrl = new URL("vendor/", location.href).href;
  tf.env.backends.onnx.wasm.wasmPaths = {
    mjs: vendorUrl + "ort-wasm-simd-threaded.mjs",
    wasm: vendorUrl + "ort-wasm-simd-threaded.wasm",
  };
  tf.env.backends.onnx.wasm.numThreads = 1;
  tf.env.backends.onnx.wasm.proxy = false;
  offlinePipes[direction] = await tf.pipeline("translation", "Xenova/opus-mt-" + direction, { dtype: "q8" });
  return offlinePipes[direction];
}
async function offlineTranslateChunk(text) {
  const pipe = await offlinePipe(offlineDirection(trSettings.target));
  const out = await pipe(text);
  return (Array.isArray(out) ? out[0].translation_text : out.translation_text) || "";
}


async function ensureConfigured() {
  const direction = offlineDirection(trSettings.target);
  if (trSettings.provider === "offline") {
    if (!direction) { showNotice(t("trOfflineUnsupported")); return false; }
    const st = await updateOfflineStatus();
    if (st && st[direction].downloaded) return true;
  } else if (trConfigured()) {
    return true;
  }
  const choice = await showModal(t("trMenuTitle"), t("trNotConfigured"), [
    ...(direction ? [{ label: t("trOfflineDownloadBtn"), value: "download", primary: true }] : []),
    { label: t("trGoSettingsApi"), value: "settings" },
    { label: t("cancel"), value: false },
  ]);
  if (choice === "download") {
    if (!(await downloadOfflineModel(direction))) return false;
    trSettings.provider = "offline";
    document.getElementById("tr-provider").value = "offline";
    await saveTrSettings();
    return true;
  }
  if (choice === "settings" && window.__openSettings) window.__openSettings();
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

const TR_LANGS = [["zh", "langZh"], ["en", "langEn"], ["ja", "langJa"], ["ko", "langKo"],
  ["fr", "langFr"], ["de", "langDe"], ["es", "langEs"], ["ru", "langRu"]];
async function pickTargetLanguage() {
  const opts = TR_LANGS.map(([code, key]) =>
    `<option value="${code}"${code === trSettings.target ? " selected" : ""}>${t(key)}</option>`).join("");
  const choice = await showModal(t("trMenuTitle"),
    `<label class="tr-pick-lang"><span>${t("trTranslateTo")}</span><select id="tr-pick-lang">${opts}</select></label>`,
    [{ label: t("trStartTranslate"), value: true, primary: true }, { label: t("cancel"), value: false }]);
  if (!choice) return false;
  const sel = document.getElementById("tr-pick-lang");
  if (sel) {
    trSettings.target = sel.value;
    document.getElementById("tr-target").value = sel.value;
    await saveTrSettings(); // remember last chosen language
  }
  return true;
}
async function showTranslationView(view) {
  if (!bilingual) return;
  bilingual.view = view;
  if (view === "original") await renderMarkdown(bilingual.original, currentPath);
  else if (view === "bilingual") await renderBilingual();
  else await renderMarkdown(bilingual.translated, currentPath);
  const actions = [];
  if (view !== "original") actions.push({ label: t("trShowOriginal"), fn: () => showTranslationView("original") });
  if (view !== "translated") actions.push({ label: t("trShowTranslated"), fn: () => showTranslationView("translated") });
  if (view !== "bilingual") actions.push({ label: t("trBilingual"), fn: () => showTranslationView("bilingual") });
  actions.push({ label: t("trSaveAs"), fn: saveTranslated });
  actions.push({ label: t("trRetranslate"), fn: () => translateWhole(true) });
  showNotice(bilingual.fromCache ? t("trFromCache") : t("trDone"), actions);
}

async function translateSelection(force = false) {
  const sel = currentSelectionText();
  if (!sel) { showNotice(t("trNoSelection")); return; }
  if (!force && !(await pickTargetLanguage())) return;
  if (!(await ensureConfigured())) return;
  showNotice(t("trTranslating", { done: 0, total: 1 }));
  try {
    let translated = force ? null : await trCacheGet(sel.text);
    if (!translated) {
      translated = await translateChunked(sel.text, (d, total) =>
        showNotice(t("trTranslating", { done: d, total })));
      await trCacheSet(sel.text, translated);
    }
    document.getElementById("notice-bar").hidden = true;
    const actions = [
      { label: t("trCopy"), value: "copy", primary: true },
    ];
    if (sel.inEditor) actions.push({ label: t("trReplaceSel"), value: "replace" });
    actions.push({ label: t("trRetranslate"), value: "retranslate" });
    actions.push({ label: t("close"), value: "close" });
    const choice = await showModal(t("trSelTitle"),
      `<div class="tr-result">${translated.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</div>`,
      actions);
    if (choice === "retranslate") { translateSelection(true); return; }
    if (choice === "copy") { try { await navigator.clipboard.writeText(translated); } catch { /* ignore */ } }
    if (choice === "replace" && sel.inEditor) {
      editorEl.setRangeText(translated, sel.start, sel.end);
      editorEl.dispatchEvent(new Event("input"));
    }
  } catch (err) {
    showNotice(t("trFailed", { msg: err.message || err }));
  }
}

async function translateWhole(force = false) {
  const original = editorEl.value || savedContent;
  if (!original.trim()) { showNotice(t("trNoSelection")); return; }
  if (!force && !(await pickTargetLanguage())) return;
  if (!(await ensureConfigured())) return;
  showNotice(t("trTranslating", { done: 0, total: 1 }));
  try {
    let translated = force ? null : await trCacheGet(original);
    const fromCache = !!translated;
    if (!translated) {
      translated = await translateChunked(original, (d, total) =>
        showNotice(t("trTranslating", { done: d, total })));
      await trCacheSet(original, translated);
    }
    bilingual = { original, translated, view: "translated", fromCache };
    await showTranslationView("translated"); // translation only by default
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

window.__trTest = { protectMarkdown, restoreMarkdown, segmentText };
