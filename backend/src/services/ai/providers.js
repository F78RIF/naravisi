// NaraVisi · backend/src/services/ai/providers.js
// Fungsi   : Provider AI cloud untuk mode direct (Vercel), dipanggil dengan fetch tanpa SDK:
//            - Gemini (generativelanguage.googleapis.com, REST v1beta) dengan keluaran JSON terstruktur (responseSchema);
//              model Gemma → mode teks. Padanan ai-service/app/gemini.py.
//            - OpenRouter / Hugging Face Inference Providers (format OpenAI Chat Completions). Padanan cloud.py.
//            - Lama istirahat setelah 429: RetryInfo.retryDelay, kuota harian (…PerDay… → tengah malam waktu Pasifik),
//              header Retry-After / X-RateLimit-Reset. Padanan kuota.py.
//            Kunci API hanya dikirim di header ke penyedia; tidak pernah dicatat atau dikembalikan dalam pesan galat.
// Kebutuhan: RF-10, PF-04, PF-13
// Terkait  : services/ai/prompts.js, services/ai/directAiClient.js, ai-service/app/{gemini,cloud,kuota}.py

import {
  buildUserPrompt, JENIS, JSON_NOTE, KEYAKINAN, parseStructured, ProviderError, SYSTEM_INSTRUCTION, validateCaption,
} from './prompts.js';

export const DEFAULT_COOLDOWN = 60;
const MAX_COOLDOWN = 26 * 3600;
const clamp = (s) => Math.max(1, Math.min(Number(s), MAX_COOLDOWN));

/** Detik sampai tengah malam waktu Pasifik (reset kuota harian Gemini) + 5 dtk. */
export function secondsUntilPacificMidnight(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(now).map((p) => [p.type, Number(p.value)]));
  const lewat = ((parts.hour % 24) * 3600) + parts.minute * 60 + parts.second;
  return clamp(86400 - lewat + 5);
}

function* jelajah(node) {
  if (Array.isArray(node)) for (const v of node) yield* jelajah(v);
  else if (node && typeof node === 'object') {
    yield node;
    for (const v of Object.values(node)) yield* jelajah(v);
  }
}

// [PF-13] Cadangan AI cloud gratis — 429 Gemini → berapa detik model diistirahatkan
export function retryAfterFromGemini(errorBody, now = new Date()) {
  const err = errorBody?.error ?? errorBody ?? {};
  const text = String(err.message ?? '');
  let perDay = text.replace(/_/g, '').toLowerCase().includes('perday');
  let delay = null;
  for (const node of jelajah(err.details)) {
    const id = `${node.quotaId ?? ''}${node.quotaMetric ?? ''}`.replace(/_/g, '').toLowerCase();
    if (id.includes('perday')) perDay = true;
    const m = /^\s*([0-9]+(?:\.[0-9]+)?)\s*s\s*$/.exec(String(node.retryDelay ?? ''));
    if (m) delay = Number(m[1]);
  }
  if (delay === null) {
    const m = /retry in ([0-9]+(?:\.[0-9]+)?)\s*s/i.exec(text);
    if (m) delay = Number(m[1]);
  }
  if (perDay) return secondsUntilPacificMidnight(now);
  return delay !== null ? clamp(delay) : DEFAULT_COOLDOWN;
}

// [PF-13] Cadangan AI cloud gratis — 429/402 OpenRouter/HF → Retry-After (detik) atau X-RateLimit-Reset (epoch)
export function retryAfterFromHeaders(headers, now = new Date()) {
  const get = (k) => String((typeof headers?.get === 'function' ? headers.get(k) : headers?.[k]) ?? '').trim();
  const ra = get('retry-after');
  if (ra && Number.isFinite(Number(ra))) return clamp(Number(ra));
  const reset = get('x-ratelimit-reset');
  if (reset && Number.isFinite(Number(reset))) {
    let v = Number(reset);
    if (v > 1e12) v /= 1000;
    if (v > 1e9) return clamp(v - now.getTime() / 1000);
    return clamp(v);
  }
  return DEFAULT_COOLDOWN;
}

const redact = (text, secret) => (secret ? String(text).split(secret).join('[DISAMARKAN]') : String(text));
const isTimeout = (err) => err?.name === 'TimeoutError' || err?.name === 'AbortError';

const GEMINI_SCHEMA = {
  type: 'OBJECT',
  properties: {
    jenis: { type: 'STRING', enum: JENIS },
    ringkasan: { type: 'STRING' },
    detail: { type: 'STRING' },
    teks_dalam_gambar: { type: 'STRING' },
    keyakinan: { type: 'STRING', enum: KEYAKINAN },
  },
  required: ['jenis', 'ringkasan', 'keyakinan'],
  propertyOrdering: ['jenis', 'ringkasan', 'detail', 'teks_dalam_gambar', 'keyakinan'],
};
const BLOCK_REASONS = ['SAFETY', 'BLOCKLIST', 'PROHIBITED', 'SPII', 'IMAGE_SAFETY'];
const TEXT_ONLY_HINTS = ['json mode is not enabled', 'developer instruction is not enabled', 'system instruction is not',
  'response_schema', 'response schema'];
export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

/** Gemma lewat Gemini API tidak mendukung JSON mode & system instruction → langsung mode teks. */
export const jsonModeDefault = (model) => !String(model).trim().toLowerCase().startsWith('gemma');

/**
 * Provider Gemini untuk satu model. describe({ base64, mime, lang, context, timeoutMs }) → objek terstruktur tervalidasi.
 */
export function createGeminiProvider({ apiKey, model, maxOutputTokens = 4096, thinkingBudget = null, timeoutMs = 15000,
  retries = 1, fetchImpl = globalThis.fetch, baseUrl = GEMINI_BASE, now = () => new Date() }) {
  let jsonMode = jsonModeDefault(model);

  function body(base64, mime, context, lang) {
    let prompt = buildUserPrompt(context, lang);
    const generationConfig = { temperature: 0.2, maxOutputTokens };
    const out = { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mime, data: base64 } }, { text: prompt }] }], generationConfig };
    if (jsonMode) {
      out.systemInstruction = { parts: [{ text: SYSTEM_INSTRUCTION }] };
      generationConfig.responseMimeType = 'application/json';
      generationConfig.responseSchema = GEMINI_SCHEMA;
      if (thinkingBudget !== null && Number.isFinite(thinkingBudget)) generationConfig.thinkingConfig = { thinkingBudget };
    } else {
      prompt = `${SYSTEM_INSTRUCTION}\n${JSON_NOTE}\n\n${prompt}`;
      out.contents[0].parts[1].text = prompt;
    }
    return out;
  }

  // [PF-04] Cadangan AI Gemini → BLIP — 429/kunci salah/offline/5xx → ProviderError dengan kode stabil (router memutuskan cadangan)
  async function call(payload, batasMs) {
    for (let attempt = 0; ; attempt += 1) {
      let res;
      try {
        res = await fetchImpl(`${baseUrl}/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(batasMs),
        });
      } catch (err) {
        if (isTimeout(err)) throw new ProviderError('MODEL_TIMEOUT', 'Gemini terlalu lama menjawab.');
        if (attempt < retries) continue;
        throw new ProviderError('MODEL_UNAVAILABLE', 'Gemini tidak dapat dihubungi.');
      }
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (res.ok) return data;
      const status = res.status;
      const msg = String(data?.error?.message ?? '').toLowerCase();
      if (status === 429) {
        // [PF-13] Cadangan AI cloud gratis — 429 tidak diulang; lama istirahat dari RetryInfo / kuota harian → router melompat ke penyedia berikutnya
        throw new ProviderError('MODEL_BUSY', 'Layanan AI sedang sibuk atau kuota Gemini habis. Coba lagi sebentar.',
          { retryAfter: retryAfterFromGemini(data, now()) });
      }
      if (status === 401 || status === 403 || (status === 400 && (msg.includes('api_key_invalid') || msg.includes('api key not valid')))) {
        throw new ProviderError('MODEL_AUTH', 'Kunci API Gemini tidak valid atau tidak punya akses.');
      }
      if (status === 400 && jsonMode && TEXT_ONLY_HINTS.some((h) => msg.includes(h))) {
        const e = new ProviderError('MODEL_ERROR', 'mode teks');
        e.textModeNeeded = true;
        throw e;
      }
      if (status === 504) throw new ProviderError('MODEL_TIMEOUT', 'Gemini terlalu lama menjawab.');
      if (status >= 500) {
        if (attempt < retries) continue;
        throw new ProviderError('MODEL_UNAVAILABLE', 'Gemini tidak dapat dihubungi.');
      }
      throw new ProviderError('MODEL_ERROR', `Gemini menolak permintaan: ${redact(data?.error?.message ?? status, apiKey).slice(0, 200)}`);
    }
  }

  // [RF-10] Menerima & menyimpan deskripsi — memanggil Gemini dan memvalidasi JSON terstruktur
  async function describe({ base64, mime, lang = 'id', context = null, timeoutMs: batas = timeoutMs }) {
    const batasMs = Math.max(1000, Math.min(timeoutMs, batas));
    let data;
    try {
      data = await call(body(base64, mime, context, lang), batasMs);
    } catch (err) {
      if (!err.textModeNeeded) throw err;
      jsonMode = false; // model menolak JSON mode/system instruction → ulangi sekali dalam mode teks
      data = await call(body(base64, mime, context, lang), batasMs);
    }
    if (data?.promptFeedback?.blockReason
      || (data?.candidates ?? []).some((c) => BLOCK_REASONS.some((r) => String(c?.finishReason ?? '').toUpperCase().includes(r)))) {
      throw new ProviderError('MODEL_SAFETY', 'Gambar ini tidak dapat dideskripsikan karena ditahan filter keamanan AI.');
    }
    const raw = (data?.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
    if (!jsonMode) return validateCaption(parseStructured(raw), { potong: true });
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new ProviderError('MODEL_BAD_OUTPUT', 'Jawaban Gemini tidak sesuai format.');
    }
    return validateCaption(parsed);
  }

  return { provider: 'gemini', model, describe, get jsonMode() { return jsonMode; } };
}

export const CLOUD_BASE = { openrouter: 'https://openrouter.ai/api/v1', hf: 'https://router.huggingface.co/v1' };
const LABEL = { openrouter: 'OpenRouter', hf: 'Hugging Face' };

/** Provider OpenRouter / Hugging Face (format OpenAI Chat Completions, gambar sebagai data URL). */
export function createOpenAICompatProvider({ provider, apiKey, model, timeoutMs = 20000, fetchImpl = globalThis.fetch, baseUrl, now = () => new Date() }) {
  if (!CLOUD_BASE[provider]) throw new Error(`Provider cloud tidak dikenal: ${provider}`);
  const url = `${(baseUrl ?? CLOUD_BASE[provider]).replace(/\/+$/, '')}/chat/completions`;
  const label = LABEL[provider];

  // [PF-13] Cadangan AI cloud gratis — 429/402 kuota, 401/403 kunci, 5xx, timeout → ProviderError (rantai lanjut)
  async function describe({ base64, mime, lang = 'id', context = null, timeoutMs: batas = timeoutMs }) {
    const headers = { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' };
    if (provider === 'openrouter') headers['x-title'] = 'NaraVisi'; // nama aplikasi saja, tanpa data pengguna
    const payload = {
      model,
      temperature: 0.2,
      max_tokens: 1024,
      messages: [
        { role: 'system', content: `${SYSTEM_INSTRUCTION}\n${JSON_NOTE}` },
        { role: 'user', content: [
          { type: 'text', text: buildUserPrompt(context, lang) },
          { type: 'image_url', image_url: { url: `data:${mime};base64,${base64}` } },
        ] },
      ],
    };
    let res;
    try {
      res = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(payload), signal: AbortSignal.timeout(Math.max(1000, Math.min(timeoutMs, batas))) });
    } catch (err) {
      if (isTimeout(err)) throw new ProviderError('MODEL_TIMEOUT', `${label} terlalu lama menjawab.`);
      throw new ProviderError('MODEL_UNAVAILABLE', `${label} tidak dapat dihubungi.`);
    }
    const status = res.status;
    if (status === 402 || status === 429) {
      throw new ProviderError('MODEL_BUSY', `Kuota gratis ${label} sedang habis.`, { retryAfter: retryAfterFromHeaders(res.headers, now()) });
    }
    if (status === 401 || status === 403) throw new ProviderError('MODEL_AUTH', `Kunci ${label} ditolak.`);
    if (status >= 500) throw new ProviderError('MODEL_UNAVAILABLE', `${label} sedang bermasalah.`);
    if (status >= 400) throw new ProviderError('MODEL_ERROR', `${label} menolak permintaan (kode ${status}).`);
    let body;
    try {
      body = await res.json();
    } catch {
      throw new ProviderError('MODEL_BAD_OUTPUT', `Jawaban ${label} tidak dapat dibaca.`);
    }
    let raw = body?.choices?.[0]?.message?.content;
    if (raw === undefined) throw new ProviderError('MODEL_BAD_OUTPUT', `Jawaban ${label} tidak dapat dibaca.`);
    if (Array.isArray(raw)) raw = raw.filter((p) => p && typeof p === 'object').map((p) => String(p.text ?? '')).join(' ');
    return validateCaption(parseStructured(String(raw ?? '')), { potong: true });
  }

  return { provider, model, describe };
}
