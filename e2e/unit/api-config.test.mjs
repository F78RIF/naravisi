// NaraVisi · e2e/unit/api-config.test.mjs
// Fungsi   : Tes unit shared/config.js (alamat API & apiFetch) dengan chrome.* dan fetch tiruan, tanpa browser.
//            B-02: alamat server tanpa /api/v1 dilengkapi. B-03: jawaban 2xx bukan JSON → galat jelas, bukan null.
//            Deploy: server online tidur (Render / Hugging Face) → pesan dibacakan SEKALI, tunggu /health dengan jeda
//            bertahap, ulang permintaan (maks. ±90 dtk); halaman HTML "loading" Render dianggap tidur, domain lain → B-03.
//            Endpoint berat (bangunkan) → /health dulu bila kontak terakhir > 10 menit.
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

const { apiFetch, ApiError, DEFAULTS, DOMAIN_NGROK, DOMAIN_SERVER_TIDUR, isNgrokHost, isServerTidurHost, KUNCI_KONTAK, normalisasiApiBase, serverHeaders, setWakeNotifier, tungguServerBangun, WAKE, WAKE_TEXT } = await import('../../extension/shared/config.js');

// Waktu tunggu dipersingkat agar tes cepat (aslinya 90 dtk, jeda 2–10 dtk, cek awal 4 dtk, lama tidak dipakai 10 menit).
assert.equal(WAKE.maxMs, 90000);
assert.deepEqual(WAKE.jedaMs, [2000, 3000, 5000, 8000, 10000]);
assert.equal(WAKE.idleMs, 600000);
WAKE.maxMs = 80;
WAKE.jedaMs = [10];
WAKE.cekMs = 50;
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

// [RNF-12] Info saat AI/server mati — diuji: SEMUA domain ngrok di satu konstanta; domain palsu yang mirip ditolak
test('ngrok: satu konstanta DOMAIN_NGROK berisi kelima domain dan beku', () => {
  assert.deepEqual([...DOMAIN_NGROK].sort(), ['ngrok-free.app', 'ngrok-free.dev', 'ngrok.app', 'ngrok.dev', 'ngrok.io']);
  assert.ok(Object.isFrozen(DOMAIN_NGROK));
});

test('ngrok: domain pemilik proyek & semua akhiran dikenali → header ngrok-skip-browser-warning', () => {
  const asli = ['lapped-observant-quirk.ngrok-free.dev', 'LAPPED-OBSERVANT-QUIRK.NGROK-FREE.DEV:443', 'a.b.ngrok-free.app',
    'x.ngrok.app', 'x.ngrok.dev', 'x.ngrok.io'];
  for (const h of asli) assert.equal(isNgrokHost(h), true, h);
  for (const d of DOMAIN_NGROK) {
    assert.deepEqual(serverHeaders(`https://contoh.${d}/api/v1`), { 'ngrok-skip-browser-warning': '1' }, d);
  }
  assert.deepEqual(serverHeaders('https://lapped-observant-quirk.ngrok-free.dev/api/v1'), { 'ngrok-skip-browser-warning': '1' });
});

test('ngrok: domain palsu yang mirip TIDAK dikenali (tanpa header)', () => {
  const palsu = [
    'lapped-observant-quirk.ngrok-free.dev.jahat.example', // akhiran ngrok di tengah
    'ngrok-free.dev', 'ngrok.io', // domain induk tanpa subdomain bukan alamat tunnel
    'xngrok-free.dev', 'bukanngrok.io', 'contoh-ngrok.app', // tanpa titik pemisah
    'contoh.ngrok-free.devv', 'contoh.ngrok.iox', 'contoh.ngrok-free.de', 'contoh.ngrok.co',
    'contoh.ngrok_free.dev', 'contoh.ngrokfree.app', 'contoh.b4a.run', '', null,
  ];
  for (const h of palsu) assert.equal(isNgrokHost(h), false, String(h));
  assert.deepEqual(serverHeaders('https://ngrok-free.dev.jahat.example/api/v1'), {});
});

test('ngrok: apiFetch & cek /health ke domain .ngrok-free.dev mengirim header', async () => {
  store.sync.apiBase = 'https://lapped-observant-quirk.ngrok-free.dev/api/v1';
  fakeFetch(() => json(200, { ok: true }));
  await apiFetch('/me');
  assert.equal(calls[0].init.headers['ngrok-skip-browser-warning'], '1');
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

// ---------------------------------------------------------------------------
// Render Free (jalur utama): halaman HTML "loading" saat bangun, jeda bertahap ±90 dtk, /health sebelum endpoint berat.
// ---------------------------------------------------------------------------
const RENDER = 'https://naravisi.onrender.com/api/v1';

test('Render: domain *.onrender.com & *.hf.space dikenali sebagai server yang bisa tidur; domain lain/mirip tidak', () => {
  for (const h of ['naravisi.onrender.com', 'NAMA.ONRENDER.COM:443', 'nama-naravisi.hf.space']) assert.equal(isServerTidurHost(h), true, h);
  for (const h of ['onrender.com.jahat.example', 'bukanonrender.com', 'contoh.id', 'localhost:3000', '']) assert.equal(isServerTidurHost(h), false, h);
});

test('Render: HTML loading (200) → "Server sedang dinyalakan" dibacakan SEKALI → coba ulang → sukses', async () => {
  store.sync.apiBase = RENDER;
  let health = 0;
  let me = 0;
  fakeFetch((url) => {
    if (url.endsWith('/health')) return (health += 1) < 2 ? html(200, '<title>Service waking up</title>') : json(200, { status: 'ok' });
    return (me += 1) === 1 ? html(200, '<title>Service waking up</title>') : json(200, { nama: 'Rina' });
  });
  assert.deepEqual(await apiFetch('/me'), { nama: 'Rina' });
  assert.deepEqual(spoken, [WAKE_TEXT]);
  assert.equal(health, 2); // HTML di /health juga = belum bangun
  assert.equal(me, 2);
});

test('Render: 503 → coba ulang → sukses; HTML 404 dari Render juga dianggap sedang dinyalakan', async () => {
  for (const pertama of [() => html(503), () => html(404, 'Not Found')]) {
    store.sync.apiBase = RENDER;
    spoken.length = 0;
    let n = 0;
    fakeFetch((url) => (url.endsWith('/health') ? json(200, { status: 'ok' }) : (n += 1) === 1 ? pertama() : json(201, { ok: true })));
    assert.deepEqual(await apiFetch('/descriptions', { method: 'POST', body: { a: 1 } }), { ok: true });
    assert.equal(n, 2);
    assert.deepEqual(spoken, [WAKE_TEXT]);
  }
});

test('Render: /health sudah sehat tetapi permintaan masih HTML → diulang lagi (tanpa pesan kedua) sampai sukses', async () => {
  store.sync.apiBase = RENDER;
  let n = 0;
  fakeFetch((url) => (url.endsWith('/health') ? json(200, { status: 'ok' }) : (n += 1) <= 2 ? html(200) : json(200, { ok: 3 })));
  assert.deepEqual(await apiFetch('/me'), { ok: 3 });
  assert.equal(n, 3);
  assert.deepEqual(spoken, [WAKE_TEXT]);
});

test('Render: habis waktu → SERVER_STARTING berpesan jelas (alamat API di Pengaturan), tidak menunggu selamanya', async () => {
  store.sync.apiBase = RENDER;
  fakeFetch(() => html(200, '<title>Service waking up</title>'));
  const mulai = Date.now();
  await assert.rejects(apiFetch('/me'), (err) => {
    assert.equal(err.code, 'SERVER_STARTING');
    assert.match(err.message, /\(naravisi\.onrender\.com\) belum menyala setelah 0 detik/);
    assert.match(err.message, /Pengaturan/);
    assert.equal(err.retryable, true);
    return true;
  });
  assert.ok(Date.now() - mulai < 2000);
  assert.deepEqual(spoken, [WAKE_TEXT]);
});

// ---------------------------------------------------------------------------
// Back4app Containers (jalur utama, *.b4a.run): perlakuan sama seperti Render.
// ---------------------------------------------------------------------------
const B4A = 'https://naravisi-abc123.b4a.run/api/v1';

test('Back4app: daftar domain server-tidur satu konstanta (b4a.run, onrender.com, hf.space, azurecontainerapps.io), tidak bisa diubah saat jalan', () => {
  assert.deepEqual([...DOMAIN_SERVER_TIDUR], ['b4a.run', 'onrender.com', 'hf.space', 'azurecontainerapps.io']);
  assert.equal(isServerTidurHost('naravisi.kuning-123.southeastasia.azurecontainerapps.io'), true);
  assert.equal(Object.isFrozen(DOMAIN_SERVER_TIDUR), true);
});

test('Back4app: *.b4a.run dikenali (huruf besar & port diabaikan); domain mirip/palsu tidak', () => {
  for (const h of ['naravisi-abc123.b4a.run', 'NARAVISI-ABC123.B4A.RUN:443', 'a.b.b4a.run', 'b4a.run']) assert.equal(isServerTidurHost(h), true, h);
  for (const h of ['b4a.run.jahat.example', 'bukanb4a.run', 'b4a.running.id', 'b4a.app', 'back4app.com']) assert.equal(isServerTidurHost(h), false, h);
});

test('Back4app: 502 lalu HTML saat kontainer bangun → "Server sedang dinyalakan" SEKALI → coba ulang → sukses', async () => {
  store.sync.apiBase = B4A;
  let health = 0;
  let n = 0;
  fakeFetch((url) => {
    if (url.endsWith('/health')) return (health += 1) < 2 ? html(502, 'Bad Gateway') : json(200, { status: 'ok' });
    return (n += 1) === 1 ? html(200, '<title>Starting container</title>') : json(201, { text: 'Kucing di sofa' });
  });
  assert.deepEqual(await apiFetch('/descriptions', { method: 'POST', body: { a: 1 } }), { text: 'Kucing di sofa' });
  assert.equal(n, 2);
  assert.deepEqual(spoken, [WAKE_TEXT]);
});

test('Back4app: habis waktu → SERVER_STARTING menyebut host b4a.run, bisa dicoba lagi', async () => {
  store.sync.apiBase = B4A;
  fakeFetch(() => html(503));
  await assert.rejects(apiFetch('/me'), (err) => {
    assert.equal(err.code, 'SERVER_STARTING');
    assert.match(err.message, /\(naravisi-abc123\.b4a\.run\) belum menyala setelah 0 detik/);
    assert.equal(err.retryable, true);
    return true;
  });
  assert.deepEqual(spoken, [WAKE_TEXT]);
});

test('Back4app: bangunkan → /health dulu bila kontak terakhir > 10 menit', async () => {
  store.sync.apiBase = B4A;
  store.local[KUNCI_KONTAK] = { apiBase: B4A, at: Date.now() - 11 * 60 * 1000 };
  fakeFetch((url) => json(url.endsWith('/health') ? 200 : 201, { status: 'ok' }));
  await apiFetch('/descriptions', { method: 'POST', body: { a: 1 }, bangunkan: true });
  assert.match(calls[0].url, /\/health$/);
  assert.match(calls[1].url, /\/descriptions$/);
  assert.deepEqual(spoken, []);
});

test('B-03 tetap untuk domain lain: HTML 200 dari contoh.id → BAD_RESPONSE "bukan server NaraVisi", tanpa menunggu', async () => {
  store.sync.apiBase = 'https://contoh.id/api/v1';
  fakeFetch(() => html(200));
  await assert.rejects(apiFetch('/me'), (err) => err.code === 'BAD_RESPONSE' && /contoh\.id menjawab, tetapi bukan server NaraVisi/.test(err.message));
  assert.equal(calls.length, 1);
  assert.deepEqual(spoken, []);
});

test('jeda bertahap: pemeriksaan /health makin jarang (jedaMs) hingga batas waktu', async () => {
  const lama = { maxMs: WAKE.maxMs, jedaMs: WAKE.jedaMs };
  Object.assign(WAKE, { maxMs: 200, jedaMs: [10, 30, 60] });
  try {
    const waktu = [];
    fakeFetch((url) => {
      if (url.endsWith('/health')) waktu.push(Date.now());
      return html(503);
    });
    await assert.rejects(tungguServerBangun(RENDER, { onWaking: null }), (e) => e.code === 'SERVER_STARTING');
    const jarak = waktu.slice(1).map((t, i) => t - waktu[i]);
    assert.ok(jarak.length >= 3, `cek /health: ${waktu.length}`);
    assert.ok(jarak[0] >= 8 && jarak[1] >= 27 && jarak[2] >= 57, `jarak: ${jarak.join(', ')}`);
  } finally {
    Object.assign(WAKE, lama);
  }
});

test('bangunkan: kontak terakhir > 10 menit → GET /health dulu, baru POST; kontak baru-baru ini → langsung POST', async () => {
  store.sync.apiBase = RENDER;
  fakeFetch((url) => (url.endsWith('/health') ? json(200, { status: 'ok' }) : json(201, { ok: true })));
  store.local[KUNCI_KONTAK] = { apiBase: RENDER, at: Date.now() - 11 * 60 * 1000 };
  await apiFetch('/descriptions', { method: 'POST', body: {}, bangunkan: true });
  assert.deepEqual(calls.map((c) => c.url.split('/').pop()), ['health', 'descriptions']);
  assert.ok(Date.now() - store.local[KUNCI_KONTAK].at < 1000); // kontak dicatat ulang
  calls.length = 0;
  await apiFetch('/descriptions', { method: 'POST', body: {}, bangunkan: true });
  assert.deepEqual(calls.map((c) => c.url.split('/').pop()), ['descriptions']);
  assert.deepEqual(spoken, []); // server sudah bangun → tidak ada pesan
});

test('bangunkan: belum pernah kontak / ganti alamat → /health dulu; tanpa bangunkan atau di localhost → tidak', async () => {
  store.sync.apiBase = RENDER;
  fakeFetch((url) => (url.endsWith('/health') ? json(200, { status: 'ok' }) : json(200, { ok: true })));
  store.local[KUNCI_KONTAK] = { apiBase: 'https://lama.onrender.com/api/v1', at: Date.now() };
  await apiFetch('/descriptions', { method: 'POST', body: {}, bangunkan: true });
  assert.equal(calls[0].url, `${RENDER}/health`);
  delete store.local[KUNCI_KONTAK];
  calls.length = 0;
  await apiFetch('/me');
  assert.deepEqual(calls.map((c) => c.url.split('/').pop()), ['me']);
  store.sync.apiBase = 'http://localhost:3000/api/v1';
  delete store.local[KUNCI_KONTAK];
  calls.length = 0;
  await apiFetch('/descriptions', { method: 'POST', body: {}, bangunkan: true });
  assert.deepEqual(calls.map((c) => c.url.split('/').pop()), ['descriptions']);
});

test('bangunkan: server tidur → pesan dibacakan SEKALI, tunggu /health, lalu POST dikirim SEKALI (kuota tidak terpakai dua kali)', async () => {
  store.sync.apiBase = RENDER;
  let health = 0;
  fakeFetch((url) => (url.endsWith('/health') ? ((health += 1) < 3 ? html(200) : json(200, { status: 'ok' })) : json(201, { ok: true })));
  assert.deepEqual(await apiFetch('/descriptions', { method: 'POST', body: { a: 1 }, bangunkan: true }), { ok: true });
  assert.equal(calls.filter((c) => c.url.endsWith('/descriptions')).length, 1);
  assert.equal(health, 3);
  assert.deepEqual(spoken, [WAKE_TEXT]);
});

test('bangunkan: domain lain menjawab HTML di /health → tidak menunggu, permintaan utama melaporkan B-03', async () => {
  store.sync.apiBase = 'https://contoh.id/api/v1';
  fakeFetch(() => html(200));
  await assert.rejects(apiFetch('/descriptions', { method: 'POST', body: {}, bangunkan: true }), (err) => err.code === 'BAD_RESPONSE');
  assert.deepEqual(calls.map((c) => c.url.split('/').pop()), ['health', 'descriptions']);
  assert.deepEqual(spoken, []);
});
