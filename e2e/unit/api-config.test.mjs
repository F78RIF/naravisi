// NaraVisi · e2e/unit/api-config.test.mjs
// Fungsi   : Tes unit shared/config.js (alamat API & apiFetch) dengan chrome.* dan fetch tiruan, tanpa browser.
//            B-02: alamat server tanpa /api/v1 dilengkapi. B-03: jawaban 2xx bukan JSON → galat jelas, bukan null.
// Kebutuhan: RF-17, RNF-06
// Pemakaian: cd e2e && npm run test:unit

import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

// chrome.* tiruan secukupnya untuk shared/config.js
const store = { sync: {}, local: {} };
const area = (name) => ({
  async get(keys) {
    if (keys && typeof keys === 'object' && !Array.isArray(keys)) return { ...keys, ...store[name] };
    if (typeof keys === 'string') return keys in store[name] ? { [keys]: store[name][keys] } : {};
    return { ...store[name] };
  },
  async set(obj) {
    Object.assign(store[name], obj);
  },
  async remove(keys) {
    for (const k of [].concat(keys)) delete store[name][k];
  },
});
globalThis.chrome = { storage: { sync: area('sync'), local: area('local') }, runtime: { sendMessage: async () => ({}) } };

const { apiFetch, ApiError, DEFAULTS, normalisasiApiBase } = await import('../../extension/shared/config.js');

const realFetch = globalThis.fetch;
const calls = [];
function fakeFetch(handler) {
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, init });
    return handler(url, init);
  };
}
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const html = (status, text = '<!doctype html><title>x</title>') => new Response(text, { status, headers: { 'content-type': 'text/html' } });

beforeEach(() => {
  store.sync = {};
  store.local = {};
  calls.length = 0;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('B-02: alamat server tanpa jalur dilengkapi /api/v1; alamat lengkap tidak diubah', () => {
  assert.equal(normalisasiApiBase('https://nama-anda.hf.space'), 'https://nama-anda.hf.space/api/v1');
  assert.equal(normalisasiApiBase('https://nama-anda.hf.space/'), 'https://nama-anda.hf.space/api/v1');
  assert.equal(normalisasiApiBase('  https://contoh.ngrok-free.app//  '), 'https://contoh.ngrok-free.app/api/v1');
  assert.equal(normalisasiApiBase('http://localhost:3000'), 'http://localhost:3000/api/v1');
  assert.equal(normalisasiApiBase('http://127.0.0.1:3000/api/v1/'), 'http://127.0.0.1:3000/api/v1');
  assert.equal(normalisasiApiBase('https://contoh.id/naravisi/api/v1'), 'https://contoh.id/naravisi/api/v1');
});

test('B-02: kosong → alamat bawaan; tanpa http(s)://, kueri, atau sandi di URL → ditolak (null)', () => {
  assert.equal(normalisasiApiBase(''), DEFAULTS.apiBase);
  assert.equal(normalisasiApiBase('   '), DEFAULTS.apiBase);
  for (const bad of ['localhost:3000', 'ftp://contoh.id', 'contoh.hf.space', 'https://', 'https://a.id/api?x=1', 'https://u:p@a.id']) {
    assert.equal(normalisasiApiBase(bad), null, bad);
  }
});

test('B-03: jawaban 200 berupa HTML (bukan server NaraVisi) → ApiError BAD_RESPONSE berpesan jelas, bukan null', async () => {
  store.sync.apiBase = 'http://127.0.0.1:3999/api/v1';
  fakeFetch(() => html(200));
  await assert.rejects(apiFetch('/me'), (err) => {
    assert.ok(err instanceof ApiError);
    assert.equal(err.code, 'BAD_RESPONSE');
    assert.match(err.message, /127\.0\.0\.1:3999 menjawab, tetapi bukan server NaraVisi/);
    assert.match(err.message, /Pengaturan/);
    return true;
  });
});

test('B-03: jawaban JSON normal tetap dikembalikan apa adanya', async () => {
  store.sync.apiBase = 'http://127.0.0.1:3999/api/v1';
  fakeFetch(() => json(200, { nama: 'Rina' }));
  assert.deepEqual(await apiFetch('/me'), { nama: 'Rina' });
  assert.equal(calls[0].url, 'http://127.0.0.1:3999/api/v1/me');
});
