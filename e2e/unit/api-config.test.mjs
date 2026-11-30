// NaraVisi · e2e/unit/api-config.test.mjs
// Fungsi   : Tes unit shared/config.js (alamat API & apiFetch) dengan chrome.* dan fetch tiruan, tanpa browser.
//            B-02: alamat server tanpa /api/v1 dilengkapi. B-03: jawaban 2xx bukan JSON → galat jelas, bukan null.
//            Deploy: server online tidur (Hugging Face) → pesan dibacakan, tunggu /health, ulang sekali (maks. ±60 dtk).
//            Cadangan ngrok: header ngrok-skip-browser-warning hanya untuk domain ngrok.
// Kebutuhan: RF-17, RNF-06, RNF-12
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

const { apiFetch, ApiError, DEFAULTS, isNgrokHost, normalisasiApiBase, serverHeaders, setWakeNotifier, WAKE, WAKE_TEXT } = await import('../../extension/shared/config.js');

// Waktu tunggu dipersingkat agar tes cepat (aslinya 60 dtk / 5 dtk).
WAKE.maxMs = 80;
WAKE.intervalMs = 10;
const spoken = [];
setWakeNotifier(async (t) => spoken.push(t));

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
  spoken.length = 0;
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

const HF = 'https://nama-naravisi.hf.space/api/v1';
const netErr = () => { throw new TypeError('Failed to fetch'); };

test('server tidur: tidak tersambung → "Server sedang dinyalakan" dibacakan SEKALI, tunggu /health, ulang permintaan sekali', async () => {
  store.sync.apiBase = HF;
  let healthCalls = 0;
  let meCalls = 0;
  fakeFetch((url) => {
    if (url.endsWith('/health')) {
      healthCalls += 1;
      return healthCalls < 3 ? html(503, 'Space is starting') : json(200, { status: 'ok', ai: { ok: true } });
    }
    meCalls += 1;
    return meCalls === 1 ? netErr() : json(200, { nama: 'Rina' });
  });
  assert.deepEqual(await apiFetch('/me'), { nama: 'Rina' });
  assert.deepEqual(spoken, [WAKE_TEXT]);
  assert.equal(WAKE_TEXT, 'Server sedang dinyalakan, tunggu sebentar.');
  assert.equal(healthCalls, 3);
  assert.equal(meCalls, 2);
});

test('server tidur: 503/502/504 HTML dari proxy → menunggu; POST diulang dengan body yang sama', async () => {
  for (const status of [502, 503, 504]) {
    store.sync.apiBase = HF;
    calls.length = 0;
    spoken.length = 0;
    let n = 0;
    fakeFetch((url) => (url.endsWith('/health') ? json(200, { status: 'ok' }) : (n += 1) === 1 ? html(status) : json(201, { ok: true })));
    assert.deepEqual(await apiFetch('/descriptions', { method: 'POST', body: { a: 1 } }), { ok: true });
    const posts = calls.filter((c) => c.url.endsWith('/descriptions'));
    assert.equal(posts.length, 2, String(status));
    assert.equal(posts[1].init.body, JSON.stringify({ a: 1 }));
    assert.deepEqual(spoken, [WAKE_TEXT]);
  }
});

test('503 dengan kode galat NaraVisi (mis. AI_UNAVAILABLE) BUKAN server tidur → langsung dilaporkan, tanpa menunggu', async () => {
  store.sync.apiBase = HF;
  fakeFetch(() => json(503, { error: { code: 'AI_UNAVAILABLE', message: 'Layanan AI sedang tidak tersedia.' } }));
  await assert.rejects(apiFetch('/descriptions', { method: 'POST', body: {} }), (err) => err.code === 'AI_UNAVAILABLE');
  assert.deepEqual(spoken, []);
  assert.equal(calls.length, 1);
});

test('server tidak bangun dalam batas waktu → SERVER_STARTING "belum menyala setelah … detik", bisa dicoba lagi', async () => {
  store.sync.apiBase = HF;
  fakeFetch((url) => (url.endsWith('/health') ? html(503) : html(503)));
  const mulai = Date.now();
  await assert.rejects(apiFetch('/me'), (err) => {
    assert.ok(err instanceof ApiError);
    assert.equal(err.code, 'SERVER_STARTING');
    assert.match(err.message, /\(nama-naravisi\.hf\.space\) belum menyala setelah 0 detik/);
    assert.equal(err.retryable, true);
    return true;
  });
  assert.ok(Date.now() - mulai < 2000);
  assert.deepEqual(spoken, [WAKE_TEXT]);
  assert.equal(calls.filter((c) => c.url.endsWith('/me')).length, 1); // tidak diulang bila server tetap tidur
});

test('server tidur lalu dialihkan ke host lain (halaman Space) → dianggap tidur, bukan jawaban NaraVisi', async () => {
  store.sync.apiBase = HF;
  let n = 0;
  fakeFetch((url) => {
    if (url.endsWith('/health')) return json(200, { status: 'ok' });
    n += 1;
    if (n === 1) {
      const r = html(200);
      Object.defineProperty(r, 'redirected', { value: true });
      Object.defineProperty(r, 'url', { value: 'https://huggingface.co/spaces/nama/naravisi' });
      return r;
    }
    return json(200, { nama: 'Rina' });
  });
  assert.deepEqual(await apiFetch('/me'), { nama: 'Rina' });
  assert.deepEqual(spoken, [WAKE_TEXT]);
});

test('server lokal (localhost) tidak menjawab → langsung "Tidak dapat terhubung", tanpa pesan menyala & tanpa menunggu', async () => {
  for (const base of ['http://localhost:3000/api/v1', 'http://127.0.0.1:9/api/v1']) {
    store.sync.apiBase = base;
    calls.length = 0;
    fakeFetch(netErr);
    await assert.rejects(apiFetch('/me'), (err) => err.code === 'BACKEND_UNREACHABLE' && /tidak menjawab/.test(err.message));
    assert.equal(calls.length, 1);
  }
  assert.deepEqual(spoken, []);
});

test('onWaking: null → menunggu tanpa membacakan (mode Baca berurutan tidak menyela pembaca layar)', async () => {
  store.sync.apiBase = HF;
  let n = 0;
  fakeFetch((url) => (url.endsWith('/health') ? json(200, { status: 'ok' }) : (n += 1) === 1 ? netErr() : json(200, { ok: 1 })));
  assert.deepEqual(await apiFetch('/me', { onWaking: null }), { ok: 1 });
  assert.deepEqual(spoken, []);
});

test('batas waktu (TIMEOUT) tidak diulang: permintaan mungkin sudah sampai server', async () => {
  store.sync.apiBase = HF;
  fakeFetch(() => {
    const e = new Error('timeout');
    e.name = 'TimeoutError';
    throw e;
  });
  await assert.rejects(apiFetch('/descriptions', { method: 'POST', body: {} }), (err) => err.code === 'TIMEOUT');
  assert.equal(calls.length, 1);
  assert.deepEqual(spoken, []);
});

test('cadangan ngrok: domain ngrok dikenali; domain lain (termasuk yang mirip) tidak', () => {
  for (const h of ['contoh.ngrok-free.app', 'contoh.ngrok-free.dev', 'a.ngrok.app', 'a.ngrok.dev', 'a.ngrok.io', 'A.NGROK-FREE.APP:443']) {
    assert.equal(isNgrokHost(h), true, h);
  }
  for (const h of ['nama.hf.space', 'ngrok-free.app.jahat.example', 'bukanngrok.io', 'localhost:3000', '']) {
    assert.equal(isNgrokHost(h), false, h);
  }
  assert.deepEqual(serverHeaders('https://contoh.ngrok-free.app/api/v1'), { 'ngrok-skip-browser-warning': '1' });
  assert.deepEqual(serverHeaders('https://nama.hf.space/api/v1'), {});
});

test('cadangan ngrok: apiFetch mengirim header ngrok-skip-browser-warning; server HF tidak', async () => {
  store.sync.apiBase = 'https://contoh.ngrok-free.app/api/v1';
  fakeFetch(() => json(200, { ok: true }));
  await apiFetch('/me');
  assert.equal(calls[0].init.headers['ngrok-skip-browser-warning'], '1');
  calls.length = 0;
  store.sync.apiBase = HF;
  await apiFetch('/me');
  assert.equal('ngrok-skip-browser-warning' in calls[0].init.headers, false);
});
