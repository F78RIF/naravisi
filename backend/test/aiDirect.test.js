// Tes mode AI direct (Vercel): rantai Gemini → OpenRouter dari Node (services/ai/*), status istirahat di basis data
// (dibagi antar-instance), batas waktu total, pemetaan galat, kesetaraan prompt dengan ai-service (Python).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';
import { createSqliteDb } from '../src/db/index.js';
import { createDbRestStore, createDirectAiClient } from '../src/services/ai/directAiClient.js';
import { buildUserPrompt, composeText, parseStructured, SYSTEM_INSTRUCTION } from '../src/services/ai/prompts.js';
import { retryAfterFromGemini, retryAfterFromHeaders, secondsUntilPacificMidnight } from '../src/services/ai/providers.js';
import { galat429, startGeminiTiruan } from './support/geminiTiruan.js';

const AI_SERVICE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../ai-service');
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array(20).fill(0)]).toString('base64');
const KUNCI = 'AIzaTiruan-JANGAN-BOCOR-1234567890';

function aiConfig(gemini, extra = {}) {
  return loadConfig({
    NODE_ENV: 'test', AI_MODE: 'direct', GEMINI_API_KEY: KUNCI, GEMINI_MODELS: 'model-a, model-b',
    GEMINI_BASE_URL: gemini.base, CAPTION_CHAIN: 'gemini,openrouter', ...extra,
  }).ai;
}

describe('Mode AI direct: rantai Gemini → OpenRouter dari Node', () => {
  let gemini;
  let db;
  before(async () => {
    gemini = await startGeminiTiruan();
  });
  after(() => gemini.close());
  beforeEach(async () => {
    gemini.calls.length = 0;
    gemini.perilaku = {};
    db = await createSqliteDb(':memory:');
  });

  const klien = (extra = {}, opsi = {}) => createDirectAiClient({
    ai: aiConfig(gemini, extra), timeoutMs: opsi.timeoutMs ?? 25000, restStore: createDbRestStore({ db }), ...opsi,
  });

  it('Gemini menjawab JSON terstruktur → teks disusun seperti layanan Python; kunci hanya di header', async () => {
    const r = await klien().caption({ imageBase64: JPG, mime: 'image/jpeg', lang: 'id', context: { alt: 'kucing "lucu"' } });
    assert.equal(r.text, 'Foto: Seekor kucing oranye tidur di atas sofa. Sofa berwarna biru.');
    assert.equal(r.provider, 'gemini');
    assert.equal(r.model, 'model-a');
    assert.equal(r.fallback, false);
    assert.equal(r.jenis, 'foto');
    assert.equal(gemini.calls.length, 1);
    assert.deepEqual({ ...gemini.calls[0], apiKey: gemini.calls[0].apiKey === KUNCI }, {
      model: 'model-a', apiKey: true, mime: 'image/jpeg', adaGambar: true, jsonMode: true, system: true,
    });
  });

  it('429 pada model pertama → model berikutnya; istirahat disimpan di DB dan dihormati INSTANCE LAIN', async () => {
    gemini.perilaku['model-a'] = { status: 429, body: galat429({ detik: 40 }) };
    const r = await klien().caption({ imageBase64: JPG, mime: 'image/png', lang: 'id' });
    assert.equal(r.model, 'model-b');
    assert.equal(r.fallback, true);
    const row = await db.get('SELECT kunci, sampai FROM istirahat_provider');
    assert.equal(row.kunci, 'gemini:model-a');
    assert.ok(Number(row.sampai) - Date.now() > 35000);
    // Instance lain (klien baru, DB sama): model-a tidak dipanggil sama sekali.
    gemini.calls.length = 0;
    const r2 = await klien().caption({ imageBase64: JPG, mime: 'image/png', lang: 'id' });
    assert.equal(r2.model, 'model-b');
    assert.deepEqual(gemini.calls.map((c) => c.model), ['model-b']);
    const h = await klien().health();
    assert.deepEqual(h.providers.find((p) => p.model === 'model-a').state, 'istirahat');
  });

  it('kuota harian (PerDay) → istirahat sampai tengah malam waktu Pasifik; semua habis → AI_BUSY', async () => {
    gemini.perilaku['*'] = { status: 429, body: galat429({ harian: true }) };
    await assert.rejects(klien().caption({ imageBase64: JPG, mime: 'image/jpeg', lang: 'id' }), { code: 'AI_BUSY', status: 503 });
    const rows = await db.all('SELECT sampai FROM istirahat_provider');
    assert.equal(rows.length, 2);
    for (const r of rows) assert.ok(Number(r.sampai) - Date.now() > 60000);
    // Saat semua istirahat, permintaan berikutnya langsung AI_BUSY tanpa memanggil Gemini.
    gemini.calls.length = 0;
    await assert.rejects(klien().caption({ imageBase64: JPG, mime: 'image/jpeg', lang: 'id' }), { code: 'AI_BUSY' });
    assert.equal(gemini.calls.length, 0);
  });

  it('filter keamanan → AI_BLOCKED tanpa mencoba cadangan', async () => {
    gemini.perilaku['model-a'] = { finishReason: 'SAFETY', body: '{}' };
    await assert.rejects(klien().caption({ imageBase64: JPG, mime: 'image/jpeg', lang: 'id' }), { code: 'AI_BLOCKED' });
    assert.deepEqual(gemini.calls.map((c) => c.model), ['model-a']);
  });

  it('503 diulang sekali lalu cadangan OpenRouter (format OpenAI, data URL, X-Title tanpa data pengguna)', async () => {
    gemini.perilaku['*'] = { status: 503 };
    const dicatat = [];
    const fetchImpl = async (url, init) => {
      if (String(url).startsWith(gemini.base)) return fetch(url, init);
      dicatat.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ choices: [{ message: { content: '```json\n{"jenis":"grafik","ringkasan":"Grafik batang penjualan","keyakinan":"sedang"}\n```' } }] }), { status: 200 });
    };
    const r = await klien({ GEMINI_MODELS: 'model-a', OPENROUTER_API_KEY: 'sk-or-v1-tiruan', OPENROUTER_MODEL: 'qwen/vl:free' }, { fetchImpl })
      .caption({ imageBase64: JPG, mime: 'image/webp', lang: 'id' });
    assert.equal(gemini.calls.length, 2); // percobaan + 1 ulangan
    assert.equal(r.provider, 'openrouter');
    assert.equal(r.text, 'Grafik: Batang penjualan.'); // label tidak diulang (sama dengan compose_text Python)
    assert.equal(r.fallback, true);
    assert.equal(dicatat[0].url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(dicatat[0].headers['x-title'], 'NaraVisi');
    assert.match(dicatat[0].body.messages[1].content[1].image_url.url, /^data:image\/webp;base64,/);
  });

  it('model Gemma → mode teks (tanpa systemInstruction/JSON mode); JSON di dalam teks diurai', async () => {
    gemini.perilaku['gemma-3-27b-it'] = { body: 'Berikut: {"jenis":"logo","ringkasan":"Logo toko buku","keyakinan":"tinggi"}' };
    const r = await klien({ GEMINI_MODELS: 'gemma-3-27b-it' }).caption({ imageBase64: JPG, mime: 'image/jpeg', lang: 'id' });
    assert.equal(r.text, 'Logo: Toko buku.');
    assert.equal(gemini.calls[0].jsonMode, false);
    assert.equal(gemini.calls[0].system, false);
  });

  it('batas waktu total (AI_TIMEOUT_MS) → AI_TIMEOUT, tidak melewati batas fungsi Vercel', async () => {
    gemini.perilaku['*'] = { delayMs: 3000 };
    const t0 = Date.now();
    await assert.rejects(klien({}, { timeoutMs: 1200 }).caption({ imageBase64: JPG, mime: 'image/jpeg', lang: 'id' }), { code: 'AI_TIMEOUT' });
    assert.ok(Date.now() - t0 < 2900, `terlalu lama: ${Date.now() - t0} ms`);
  });

  it('GIF/BMP → 415 dengan pesan perbarui extension; tanpa kunci → AI_UNAVAILABLE; /health tanpa nilai kunci', async () => {
    await assert.rejects(klien().caption({ imageBase64: JPG, mime: 'image/gif', lang: 'id' }), { code: 'IMAGE_UNSUPPORTED', status: 415 });
    const tanpa = createDirectAiClient({ ai: loadConfig({ NODE_ENV: 'test', AI_MODE: 'direct' }).ai, restStore: createDbRestStore({ db }) });
    await assert.rejects(tanpa.caption({ imageBase64: JPG, mime: 'image/jpeg', lang: 'id' }), { code: 'AI_UNAVAILABLE' });
    const h = await tanpa.health();
    assert.equal(h.ok, false);
    assert.deepEqual(h.providers.map((p) => p.state), ['tanpa_kunci', 'tanpa_kunci', 'tanpa_kunci']);
    const penuh = JSON.stringify(await klien({ OPENROUTER_API_KEY: 'sk-or-v1-rahasia', OPENROUTER_MODEL: 'm' }).health());
    assert.equal(penuh.includes(KUNCI) || penuh.includes('sk-or-v1-rahasia'), false);
    assert.equal(JSON.parse(penuh).blip, false);
  });

  it('pesan galat 4xx Gemini disamarkan bila memuat kunci', async () => {
    gemini.perilaku['*'] = { status: 400, body: { error: { code: 400, message: `Bad request for key ${KUNCI}` } } };
    await assert.rejects(klien({ GEMINI_MODELS: 'model-a' }).caption({ imageBase64: JPG, mime: 'image/jpeg', lang: 'id' }), (err) => {
      assert.equal(err.code, 'AI_FAILED');
      assert.equal(String(err.message).includes(KUNCI), false);
      return true;
    });
  });
});

describe('Mode AI direct: fungsi murni', () => {
  it('retry-after: RetryInfo, "retry in", Retry-After, X-RateLimit-Reset (ms epoch), bawaan 60', () => {
    assert.equal(retryAfterFromGemini(galat429({ detik: 12 })), 12);
    assert.equal(retryAfterFromGemini({ error: { message: 'Please retry in 7.5s.' } }), 7.5);
    assert.equal(retryAfterFromGemini({ error: { message: 'x' } }), 60);
    assert.equal(retryAfterFromHeaders(new Headers({ 'retry-after': '9' })), 9);
    const now = new Date('2026-12-05T00:00:00Z');
    assert.equal(retryAfterFromHeaders({ 'x-ratelimit-reset': String(now.getTime() + 30000) }, now), 30);
    assert.equal(retryAfterFromHeaders({}), 60);
  });

  it('tengah malam Pasifik: 23.59.00 PST → 65 detik', () => {
    assert.equal(secondsUntilPacificMidnight(new Date('2026-12-05T07:59:00Z')), 65); // 23.59.00 PST (UTC-8)
  });

  it('composeText: label tidak diulang, tulisan berurutan, keyakinan rendah diberi catatan', () => {
    assert.equal(
      composeText({ jenis: 'grafik', ringkasan: 'grafik penjualan naik', detail: 'warna biru', teks_dalam_gambar: 'Penjualan 2026.\nJan, Feb', keyakinan: 'rendah' }),
      'Grafik: Penjualan naik. Warna biru. Tulisan di gambar: Penjualan 2026, Jan, Feb. Deskripsi ini mungkin kurang tepat karena gambar kurang jelas.',
    );
    assert.equal(composeText({ jenis: 'tidak-ada', ringkasan: 'a dog', keyakinan: 'tinggi' }, 'en'), 'Image: A dog.');
  });

  it('parseStructured: bukan JSON → ringkasan teks dengan keyakinan rendah', () => {
    assert.deepEqual(parseStructured('Gambar ini menunjukkan sebuah rumah.'), {
      jenis: 'lainnya', ringkasan: 'sebuah rumah.', detail: '', teks_dalam_gambar: '', keyakinan: 'rendah',
    });
  });

  it('SYSTEM_INSTRUCTION & prompt pengguna sama persis dengan ai-service/app/prompts.py', (t) => {
    const py = process.platform === 'win32' ? 'python' : 'python3';
    const kode = `import sys, json; sys.path.insert(0, sys.argv[1]); from app.prompts import SYSTEM_INSTRUCTION, build_user_prompt
print(json.dumps({"s": SYSTEM_INSTRUCTION, "p": build_user_prompt({"alt": 'kucing "lucu"  di\\nsofa', "page_title": "Berita"}, "en")}))`;
    const r = spawnSync(py, ['-I', '-c', kode, AI_SERVICE], { encoding: 'utf8' });
    if (r.status !== 0) return t.skip(`python tidak tersedia: ${r.stderr.slice(0, 120)}`);
    const { s, p } = JSON.parse(r.stdout);
    assert.equal(SYSTEM_INSTRUCTION, s);
    assert.equal(buildUserPrompt({ alt: 'kucing "lucu"  di\nsofa', page_title: 'Berita' }, 'en'), p);
  });
});
