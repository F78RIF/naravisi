// NaraVisi · backend/test/descriptionCache.test.js
// Fungsi   : Tes "tahan kuota habis" sisi backend (PF-13): cache deskripsi per hash gambar (hit → AI tidak dipanggil),
//            bahasa lain → miss, kegagalan tidak di-cache, LRU & umur cache, kunci tanpa byte gambar mentah,
//            semua penyedia penuh (429 MODEL_BUSY) → AI_BUSY + kuota pengguna dikembalikan, /health tanpa rahasia.
// Kebutuhan: PF-13, RF-09, RNF-13
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { cacheKey, createDescriptionCache } from '../src/lib/descriptionCache.js';
import { loadConfig } from '../src/config.js';
import { Errors } from '../src/lib/errors.js';
import { createAiClient } from '../src/services/aiClient.js';
import { PNG_1PX, startTestApp } from './support/testApp.js';

// PNG 1×1 lain (piksel merah) — byte berbeda → hash berbeda
const PNG_MERAH = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

describe('PF-13 cache deskripsi per hash gambar', () => {
  let app;
  before(async () => {
    app = await startTestApp({ env: { DESCRIPTION_CACHE_SIZE: '50' } });
  });
  after(() => app.close());
  beforeEach(() => {
    app.ai.fail = null;
  });

  // [PF-13] Cadangan AI cloud gratis — diuji: cache hit tidak memanggil penyedia AI
  it('gambar sama → jawaban dari cache, AI tidak dipanggil lagi, riwayat & kuota pengguna tetap tercatat', async () => {
    const u = await app.register();
    const before = app.ai.calls;
    const a = await app.describe(u.token);
    assert.equal(a.status, 201);
    assert.equal(a.body.cache, false);
    assert.equal(app.ai.calls, before + 1);

    const b = await app.describe(u.token);
    assert.equal(b.status, 201);
    assert.equal(b.body.cache, true);
    assert.equal(b.body.text, a.body.text);
    assert.equal(app.ai.calls, before + 1, 'penyedia AI tidak dipanggil untuk gambar yang sama');
    assert.equal(b.body.kuota.terpakai, 2);
    assert.equal((await app.api('GET', '/api/v1/history', { token: u.token })).body.total, 2);

    // Saat AI sedang penuh pun gambar yang sudah pernah dijawab tetap terbaca.
    app.ai.fail = Errors.aiBusy();
    const c = await app.describe(u.token);
    assert.equal(c.status, 201);
    assert.equal(c.body.cache, true);
  });

  it('bahasa lain atau gambar lain → bukan cache hit', async () => {
    const u = await app.register();
    await app.describe(u.token, { image_base64: PNG_MERAH });
    const n = app.ai.calls;
    const en = await app.describe(u.token, { image_base64: PNG_MERAH, lang: 'en' });
    assert.equal(en.body.cache, false);
    assert.equal(app.ai.calls, n + 1);
  });

  it('kegagalan AI tidak di-cache: setelah pulih AI dipanggil lagi', async () => {
    const u = await app.register();
    const gambar = Buffer.concat([Buffer.from(PNG_1PX, 'base64'), Buffer.from('ekor-unik-gagal')]).toString('base64');
    app.ai.fail = Errors.aiBusy();
    const gagal = await app.describe(u.token, { image_base64: gambar });
    assert.equal(gagal.status, 503);
    app.ai.fail = null;
    const n = app.ai.calls;
    const ok = await app.describe(u.token, { image_base64: gambar });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.cache, false);
    assert.equal(app.ai.calls, n + 1);
  });

  it('/health memuat statistik cache tanpa isi deskripsi', async () => {
    const res = await app.api('GET', '/api/v1/health');
    assert.equal(res.body.cache.aktif, true);
    assert.ok(res.body.cache.hit >= 1);
    assert.doesNotMatch(JSON.stringify(res.body), /kucing|rahasia-uji/i);
  });
});

describe('PF-13 semua penyedia AI penuh (429) → kuota pengguna dikembalikan', () => {
  let app;
  before(async () => {
    app = await startTestApp();
  });
  after(() => app.close());

  it('ai-service 429 MODEL_BUSY → AI_BUSY 503 "penuh", kuota & riwayat tidak terpakai', async () => {
    const u = await app.register();
    const real = createAiClient({
      baseUrl: 'http://ai.test',
      timeoutMs: 1000,
      fetchImpl: async () => ({ status: 429, ok: false, json: async () => ({ detail: { code: 'MODEL_BUSY', message: 'x' } }) }),
    });
    const original = app.ai.caption;
    app.ai.caption = real.caption;
    try {
      const res = await app.describe(u.token);
      assert.equal(res.status, 503);
      assert.equal(res.body.error.code, 'AI_BUSY');
      assert.match(res.body.error.message, /penuh/);
      assert.match(res.body.error.message, /Kuota Anda tidak terpakai/);
      assert.equal((await app.api('GET', '/api/v1/me/quota', { token: u.token })).body.terpakai, 0);
      assert.equal((await app.api('GET', '/api/v1/history', { token: u.token })).body.total, 0);
    } finally {
      app.ai.caption = original;
    }
  });
});

describe('PF-13 createDescriptionCache (unit)', () => {
  it('kunci = hash SHA-256 + bahasa; tidak memuat byte gambar', () => {
    const buf = Buffer.from(PNG_1PX, 'base64');
    const key = cacheKey(buf, 'id');
    assert.match(key, /^[0-9a-f]{64}:id$/);
    assert.ok(!key.includes(PNG_1PX));
    assert.notEqual(cacheKey(buf, 'en'), key);
  });

  it('LRU: entri paling lama tidak dipakai dibuang saat penuh', () => {
    const c = createDescriptionCache({ maxEntries: 2, ttlMs: 60000 });
    c.set('a', { text: 'A' });
    c.set('b', { text: 'B' });
    assert.equal(c.get('a').text, 'A'); // a baru dipakai → b paling lama
    c.set('c', { text: 'C' });
    assert.equal(c.get('b'), null);
    assert.equal(c.get('a').text, 'A');
    assert.equal(c.info().entri, 2);
  });

  it('kedaluwarsa setelah TTL; ukuran 0 = cache mati', () => {
    let t = 0;
    const c = createDescriptionCache({ maxEntries: 5, ttlMs: 1000, now: () => t });
    c.set('a', { text: 'A' });
    t = 999;
    assert.ok(c.get('a'));
    t = 2000;
    assert.equal(c.get('a'), null);
    const mati = createDescriptionCache({ maxEntries: 0, ttlMs: 1000 });
    mati.set('a', { text: 'A' });
    assert.equal(mati.get('a'), null);
    assert.equal(mati.info().aktif, false);
  });

  it('config: DESCRIPTION_CACHE_SIZE bawaan 300, 0 diterima, negatif ditolak', () => {
    assert.equal(loadConfig({ NODE_ENV: 'test' }).descriptionCacheSize, 300);
    assert.equal(loadConfig({ NODE_ENV: 'test', DESCRIPTION_CACHE_SIZE: '0' }).descriptionCacheSize, 0);
    assert.throws(() => loadConfig({ NODE_ENV: 'test', DESCRIPTION_CACHE_SIZE: '-1' }), /DESCRIPTION_CACHE_SIZE/);
  });
});
