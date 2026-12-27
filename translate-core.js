// Translation providers: request assembly + response parsing.
// Keys come from local userData settings only; nothing is built in.
const crypto = require("crypto");

const LANG_NAMES = {
  zh: "Simplified Chinese", en: "English", ja: "Japanese", ko: "Korean",
  fr: "French", de: "German", es: "Spanish", ru: "Russian",
};
const DEEPL_LANG = { zh: "ZH", en: "EN", ja: "JA", ko: "KO", fr: "FR", de: "DE", es: "ES", ru: "RU" };
const BAIDU_LANG = { zh: "zh", en: "en", ja: "jp", ko: "kor", fr: "fra", de: "de", es: "spa", ru: "ru" };
const YOUDAO_LANG = { zh: "zh-CHS", en: "en", ja: "ja", ko: "ko", fr: "fr", de: "de", es: "es", ru: "ru" };
const GOOGLE_LANG = { zh: "zh-CN", en: "en", ja: "ja", ko: "ko", fr: "fr", de: "de", es: "es", ru: "ru" };

function md5(s) { return crypto.createHash("md5").update(s, "utf8").digest("hex"); }
function sha256(s) { return crypto.createHash("sha256").update(s, "utf8").digest("hex"); }
// Youdao v3 sign input truncation: >20 chars -> first10 + length + last10.
function youdaoInput(q) {
  return q.length <= 20 ? q : q.slice(0, 10) + q.length + q.slice(-10);
}

function buildRequest(cfg, text, target) {
  const provider = cfg && cfg.provider;
  if (provider === "openai") {
    const base = String(cfg.openaiUrl || "").replace(/\/+$/, "");
    if (!base || !cfg.openaiKey || !cfg.openaiModel) throw new Error("OpenAI-compatible API not fully configured (base URL / key / model).");
    return {
      url: base + "/chat/completions",
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + cfg.openaiKey },
        body: JSON.stringify({
          model: cfg.openaiModel,
          temperature: 0.2,
          messages: [
            { role: "system", content: `You are a professional translator. Translate the user's Markdown text into ${LANG_NAMES[target] || target}. Preserve Markdown formatting, headings, lists, tables and placeholders like ⟦0⟧ exactly. Output only the translation, no explanations.` },
            { role: "user", content: text },
          ],
        }),
      },
    };
  }
  if (provider === "deepl") {
    if (!cfg.deeplKey) throw new Error("DeepL API key not configured.");
    const plan = cfg.deeplPlan === "free" || cfg.deeplPlan === "pro"
      ? cfg.deeplPlan
      : (String(cfg.deeplKey).endsWith(":fx") ? "free" : "pro");
    const host = plan === "free" ? "api-free.deepl.com" : "api.deepl.com";
    return {
      url: `https://${host}/v2/translate`,
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "DeepL-Auth-Key " + cfg.deeplKey },
        body: JSON.stringify({ text: [text], target_lang: DEEPL_LANG[target] || "EN" }),
      },
    };
  }
  if (provider === "baidu") {
    if (!cfg.baiduId || !cfg.baiduSecret) throw new Error("Baidu Translate AppID / secret not configured.");
    const salt = String(Date.now());
    const sign = md5(cfg.baiduId + text + salt + cfg.baiduSecret);
    const params = new URLSearchParams({
      q: text, from: "auto", to: BAIDU_LANG[target] || "en",
      appid: cfg.baiduId, salt, sign,
    });
    return {
      url: "https://fanyi-api.baidu.com/api/trans/vip/translate",
      options: { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: params.toString() },
    };
  }
  if (provider === "youdao") {
    if (!cfg.youdaoId || !cfg.youdaoSecret) throw new Error("Youdao App ID / app secret not configured.");
    const salt = crypto.randomUUID();
    const curtime = String(Math.round(Date.now() / 1000));
    const sign = sha256(cfg.youdaoId + youdaoInput(text) + salt + curtime + cfg.youdaoSecret);
    const params = new URLSearchParams({
      q: text, from: "auto", to: YOUDAO_LANG[target] || "en",
      appKey: cfg.youdaoId, salt, sign, signType: "v3", curtime,
    });
    return {
      url: "https://openapi.youdao.com/api",
      options: { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: params.toString() },
    };
  }
  if (provider === "google") {
    if (!cfg.googleKey) throw new Error("Google Cloud Translation API key not configured.");
    return {
      url: "https://translation.googleapis.com/language/translate/v2?key=" + encodeURIComponent(cfg.googleKey),
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: text, target: GOOGLE_LANG[target] || "en", format: "text" }),
      },
    };
  }
  throw new Error("No translation provider configured.");
}

function parseResponse(provider, status, data) {
  const fail = (msg) => { throw new Error(msg); };
  if (provider === "openai") {
    if (status >= 400 || !data || data.error) {
      fail(`HTTP ${status}: ${(data && data.error && (data.error.message || JSON.stringify(data.error))) || "request failed"}`);
    }
    const out = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!out) fail("Empty translation returned by the model API.");
    return out.trim();
  }
  if (provider === "deepl") {
    if (status >= 400 || !data || !data.translations) {
      fail(`DeepL HTTP ${status}: ${(data && data.message) || "request failed"}`);
    }
    return data.translations.map((x) => x.text).join("\n");
  }
  if (provider === "baidu") {
    if (!data || data.error_code) {
      fail(`Baidu error ${data ? data.error_code : status}: ${data ? data.error_msg : "request failed"}`);
    }
    return (data.trans_result || []).map((x) => x.dst).join("\n");
  }
  if (provider === "youdao") {
    if (!data || String(data.errorCode) !== "0") {
      fail(`Youdao error ${data ? data.errorCode : status}${data && data.msg ? ": " + data.msg : ""}`);
    }
    return (data.translation || []).join("\n");
  }
  if (provider === "google") {
    if (status >= 400 || !data || data.error) {
      const e = data && data.error;
      fail(`Google HTTP ${status}: ${e ? (e.message || JSON.stringify(e)) : "request failed"}`);
    }
    const list = data.data && data.data.translations;
    if (!list || !list.length) fail("Empty translation returned by Google.");
    return list.map((x) => x.translatedText).join("\n");
  }
  fail("Unknown provider.");
}

async function translateText(cfg, text, target, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  const { url, options } = buildRequest(cfg, text, target);
  let res;
  try {
    res = await doFetch(url, options);
  } catch (err) {
    throw new Error(`Network error: ${err.message || err}`);
  }
  let data = null;
  const raw = await res.text();
  try { data = JSON.parse(raw); } catch { /* keep null */ }
  if (!data) throw new Error(`HTTP ${res.status}: ${raw.slice(0, 300)}`);
  return parseResponse(cfg.provider, res.status, data);
}

// GET {base}/models (OpenAI-compatible) -> array of model ids.
function buildModelsRequest(cfg) {
  const base = String((cfg && cfg.openaiUrl) || "").replace(/\/+$/, "");
  if (!base) throw new Error("Base URL not configured.");
  const headers = {};
  if (cfg.openaiKey) headers.Authorization = "Bearer " + cfg.openaiKey;
  return { url: base + "/models", options: { method: "GET", headers } };
}
function parseModelsResponse(status, data) {
  if (status >= 400 || !data || data.error) {
    const e = data && data.error;
    throw new Error(`HTTP ${status}: ${e ? (e.message || JSON.stringify(e)) : "request failed"}`);
  }
  const list = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
  return list.map((m) => (typeof m === "string" ? m : m && m.id)).filter(Boolean);
}
async function listModels(cfg, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  const { url, options } = buildModelsRequest(cfg);
  let res;
  try { res = await doFetch(url, options); }
  catch (err) { throw new Error(`Network error: ${err.message || err}`); }
  let data = null;
  const raw = await res.text();
  try { data = JSON.parse(raw); } catch { /* keep null */ }
  if (!data) throw new Error(`HTTP ${res.status}: ${raw.slice(0, 300)}`);
  return parseModelsResponse(res.status, data);
}
module.exports = { buildRequest, parseResponse, translateText, youdaoInput, md5, sha256, LANG_NAMES, buildModelsRequest, parseModelsResponse, listModels };
