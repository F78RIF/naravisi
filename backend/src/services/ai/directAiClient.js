// NaraVisi · backend/src/services/ai/directAiClient.js
// Fungsi   : Klien AI mode direct (Vercel): rantai Gemini (satu mata rantai per model) → OpenRouter → Hugging Face
//            dijalankan langsung dari Node, tanpa layanan FastAPI dan tanpa BLIP. Antarmuka sama dengan aiClient.js
//            (caption, health) sehingga descriptionService tidak berubah.
//            Status "istirahat" provider yang kuotanya habis (429) disimpan di tabel istirahat_provider, jadi berlaku
//            untuk SEMUA instance serverless (bukan hanya instance yang menerima 429). Ada batas waktu total
//            (AI_TIMEOUT_MS) agar fungsi tidak melewati batas waktu Vercel / extension.
// Kebutuhan: RF-09, RF-10, PF-04, PF-13, RNF-12
// Terkait  : services/ai/providers.js, services/ai/prompts.js, services/aiClient.js (mode service),
//            ai-service/app/service.py (CaptionRouter), db/schema.*.sql (istirahat_provider)

import { AppError, Errors } from '../../lib/errors.js';
import { composeText, ProviderError, toSentence } from './prompts.js';
import { createGeminiProvider, createOpenAICompatProvider } from './providers.js';

// Galat yang dialihkan ke provider berikutnya. MODEL_SAFETY tidak: gambarnya yang ditahan (service.py FALLBACK_CODES).
const FALLBACK_CODES = new Set(['MODEL_BUSY', 'MODEL_AUTH', 'MODEL_UNAVAILABLE', 'MODEL_TIMEOUT', 'MODEL_BAD_OUTPUT', 'MODEL_ERROR']);
/** Format yang diterima Gemini (PNG, JPEG, WebP). Extension 1.2.2 mengubah GIF/BMP/AVIF/SVG ke JPEG sebelum dikirim. */
export const DIRECT_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SISA_MIN_MS = 1500; // sisa waktu terlalu sedikit untuk mencoba provider berikutnya

/** Status istirahat provider di basis data (dibagi semua instance). Galat DB → dianggap tidak istirahat. */
export function createDbRestStore({ db, now = () => Date.now() }) {
  const upsert = db.driver === 'sqlite'
    ? 'INSERT INTO istirahat_provider (kunci, sampai, alasan) VALUES (?, ?, ?) ON CONFLICT(kunci) DO UPDATE SET ' +
      'sampai = MAX(istirahat_provider.sampai, excluded.sampai), alasan = excluded.alasan'
    : 'INSERT INTO istirahat_provider (kunci, sampai, alasan) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE ' +
      'sampai = GREATEST(sampai, VALUES(sampai)), alasan = VALUES(alasan)';
  return {
    /** Map kunci → sisa detik (> 0) untuk semua provider yang sedang istirahat. */
    async resting() {
      const t = now();
      try {
        const rows = await db.all('SELECT kunci, sampai FROM istirahat_provider WHERE sampai > ?', [t]);
        return new Map(rows.map((r) => [r.kunci, Math.max(1, Math.round((Number(r.sampai) - t) / 1000))]));
      } catch (err) {
        console.warn(`Status istirahat provider tidak terbaca (${err.code || err.message}); semua provider dicoba.`);
        return new Map();
      }
    },
    async rest(kunci, seconds, alasan = 'MODEL_BUSY') {
      try {
        await db.run(upsert, [kunci, now() + Math.round(seconds * 1000), alasan]);
        await db.run('DELETE FROM istirahat_provider WHERE sampai <= ?', [now()]);
      } catch (err) {
        console.warn(`Status istirahat provider tidak tersimpan (${err.code || err.message}).`);
      }
    },
  };
}

/** Kunci istirahat per MODEL ("gemini:gemini-2.5-flash-lite"): kuota gratis Gemini dihitung per model. */
const restKey = (link) => `${link.provider}:${link.model}`;

/** Rangkai mata rantai dari konfigurasi; provider tanpa kunci/model dilewati (dicatat di `skipped`). */
export function buildDirectLinks(ai, { fetchImpl = globalThis.fetch, now } = {}) {
  const links = [];
  const skipped = [];
  for (const name of ai.chain) {
    if (name === 'gemini') {
      if (!ai.geminiApiKey || !ai.geminiModels.length) {
        skipped.push(name);
        continue;
      }
      for (const model of ai.geminiModels) {
        links.push(createGeminiProvider({
          apiKey: ai.geminiApiKey, model, maxOutputTokens: ai.geminiMaxOutputTokens, thinkingBudget: ai.geminiThinkingBudget,
          timeoutMs: ai.geminiTimeoutMs, fetchImpl, ...(ai.geminiBaseUrl ? { baseUrl: ai.geminiBaseUrl } : {}), ...(now ? { now } : {}),
        }));
      }
    } else {
      const [key, model] = name === 'openrouter' ? [ai.openrouterApiKey, ai.openrouterModel] : [ai.hfToken, ai.hfModel];
      if (!key || !model) {
        skipped.push(name);
        continue;
      }
      const baseUrl = name === 'openrouter' ? ai.openrouterBaseUrl : ai.hfBaseUrl;
      links.push(createOpenAICompatProvider({
        provider: name, apiKey: key, model, timeoutMs: ai.cloudTimeoutMs, fetchImpl, ...(baseUrl ? { baseUrl } : {}), ...(now ? { now } : {}),
      }));
    }
  }
  return { links, skipped };
}

/** ProviderError → AppError backend (pemetaan sama dengan main.py PROVIDER_STATUS + aiClient.js). */
function toAppError(err) {
  if (err instanceof AppError) return err;
  switch (err?.code) {
    case 'MODEL_SAFETY': return Errors.aiBlocked();
    case 'MODEL_BUSY': return Errors.aiBusy();
    case 'MODEL_TIMEOUT': return Errors.aiTimeout();
    case 'MODEL_UNAVAILABLE': return Errors.aiUnavailable();
    default: return Errors.aiFailed();
  }
}

/**
 * @param {{ ai: object, timeoutMs: number, restStore: ReturnType<typeof createDbRestStore>, fetchImpl?: Function,
 *   clock?: () => number }} opsi
 */
export function createDirectAiClient({ ai, timeoutMs = 25000, restStore, fetchImpl = globalThis.fetch, clock = () => Date.now() }) {
  const { links, skipped } = buildDirectLinks(ai, { fetchImpl, now: () => new Date(clock()) });

  // [RF-09] Mengirim gambar ke AI — rantai provider cloud; [PF-13] provider istirahat dilewati, 429 → istirahat bersama
  async function caption({ imageBase64, mime = 'image/jpeg', lang, context }) {
    if (!DIRECT_MIMES.has(mime)) {
      throw new AppError(415, 'IMAGE_UNSUPPORTED',
        'Format GIF/BMP belum didukung server ini. Perbarui extension NaraVisi ke versi 1.2.2 (gambar diubah ke JPEG otomatis).');
    }
    if (!links.length) throw Errors.aiUnavailable();
    const started = clock();
    const deadline = started + timeoutMs;
    const resting = await restStore.resting();
    const errors = [];
    let data = null;
    let used = null;
    for (const link of links) {
      const rest = resting.get(restKey(link));
      if (rest) {
        errors.push(new ProviderError('MODEL_BUSY', `Kuota ${link.provider} sedang habis.`, { retryAfter: rest }));
        continue;
      }
      const sisa = deadline - clock();
      if (sisa < SISA_MIN_MS) {
        errors.push(new ProviderError('MODEL_TIMEOUT', 'Batas waktu AI habis.'));
        break;
      }
      try {
        data = await link.describe({ base64: imageBase64, mime, lang, context, timeoutMs: sisa });
        used = link;
        break;
      } catch (err) {
        if (!(err instanceof ProviderError) || !FALLBACK_CODES.has(err.code)) throw toAppError(err);
        if (err.code === 'MODEL_BUSY' && err.retryAfter) await restStore.rest(restKey(link), err.retryAfter);
        console.warn(`Provider ${restKey(link)} gagal (${err.code}); mencoba berikutnya.`);
        errors.push(err);
      }
    }
    if (!data) {
      // Ada yang kuotanya habis → AI_BUSY (kuota pengguna dikembalikan; extension memakai hasil di perangkat).
      throw toAppError(errors.find((e) => e.code === 'MODEL_BUSY') ?? errors[0] ?? new ProviderError('MODEL_UNAVAILABLE', ''));
    }
    return {
      text: composeText(data, lang),
      textEn: '',
      lang,
      model: used.model,
      latencyMs: Math.round(clock() - started),
      jenis: data.jenis,
      ringkasan: toSentence(data.ringkasan),
      detail: data.detail.trim(),
      teksDalamGambar: data.teks_dalam_gambar.trim(),
      keyakinan: data.keyakinan,
      provider: used.provider,
      fallback: errors.length > 0,
    };
  }

  // [RNF-12] Info saat AI/server mati — status rantai untuk /health (nama & model saja, tanpa nilai kunci)
  async function health() {
    const resting = await restStore.resting();
    const providers = links.map((l) => {
      const rest = resting.get(restKey(l));
      return { name: l.provider, model: l.model, state: rest ? 'istirahat' : 'ready', ...(rest ? { istirahat_detik: rest } : {}) };
    });
    providers.push(...skipped.map((name) => ({ name, model: null, state: 'tanpa_kunci' })));
    return { ok: links.length > 0, mode: 'direct', status: links.length ? 'ok' : 'tanpa_kunci', chain: ai.chain, blip: false, providers };
  }

  return { caption, health, mode: 'direct' };
}
