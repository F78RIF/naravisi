// NaraVisi · e2e/unit/whitebox-server.test.mjs
// Fungsi   : Tes white box F8 tandaServerTidur (lewat apiFetch, V(G) = 10) dan F10 tungguServerBangun (V(G) = 5)
//            di extension/shared/config.js: setiap jalur dasar dijalankan dengan Response tiruan.
//            Lihat docs/testing/WHITEBOX_NaraVisi.md bagian F8 dan F10.
// Kebutuhan: RNF-12 (server online tidur)
// Pemakaian: cd e2e && npm run test:unit

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';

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
globalThis.chrome ??= { storage: { sync: area('sync'), local: area('local') }, runtime: { sendMessage: async () => ({}) } };

const { apiFetch, setWakeNotifier, tungguServerBangun, WAKE, WAKE_TEXT } = await import('../../extension/shared/config.js');
WAKE.maxMs = 60;
WAKE.jedaMs = [10];
let tidur = 0; // berapa kali "Server sedang dinyalakan" diucapkan = berapa kali tandaServerTidur bernilai benar
setWakeNotifier(async () => {
  tidur += 1;
});

const HF = 'https://nama-naravisi.hf.space/api/v1';
const realFetch = globalThis.fetch;
/** Response tiruan minimal: ok, status, json(), redirected, url. */
const resp = ({ status = 200, body, redirected = false, url = '' }) => ({
  ok: status >= 200 && status < 300,
  status,
  redirected,
  url,
  json: async () => {
    if (body === undefined) throw new SyntaxError('bukan JSON');
    return body;
  },
});
/** Permintaan pertama = `pertama`; /health dan permintaan ulang = sehat. */
function pasang(pertama) {
  let n = 0;
  globalThis.fetch = async (u) => {
    if (u.endsWith('/health')) return resp({ body: { status: 'ok' } });
    n += 1;
    if (n === 1) {
      if (pertama === 'putus') throw new TypeError('Failed to fetch');
      return resp(pertama);
    }
    return resp({ body: { ulang: true } });
  };
}

beforeEach(() => {
  store.sync.apiBase = HF;
  tidur = 0;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('WB F8 tandaServerTidur — jalur dasar (V(G) = 10)', () => {
  test('jalur 1: tidak tersambung (res = null) → tidur (node 2 benar)', async () => {
    pasang('putus');
    assert.deepEqual(await apiFetch('/me'), { ulang: true });
    assert.equal(tidur, 1);
  });

  test('jalur 2: 503 tanpa kode NaraVisi → tidur (node 3 & 4 benar)', async () => {
    pasang({ status: 503 });
    assert.deepEqual(await apiFetch('/me'), { ulang: true });
    assert.equal(tidur, 1);
  });

  test('jalur 3: 503 DENGAN kode NaraVisi (JSON), tidak dialihkan → bukan tidur (node 4, 6, 7 salah)', async () => {
    pasang({ status: 503, body: { error: { code: 'AI_UNAVAILABLE', message: 'AI mati.' } } });
    await assert.rejects(apiFetch('/me'), (e) => e.code === 'AI_UNAVAILABLE');
    assert.equal(tidur, 0);
  });

  test('jalur 4: 200 JSON biasa, tidak dialihkan → bukan tidur (node 3, 6, 7 salah)', async () => {
    pasang({ body: { nama: 'Rina' } });
    assert.deepEqual(await apiFetch('/me'), { nama: 'Rina' });
    assert.equal(tidur, 0);
  });

  test('jalur 5: dialihkan ke host lain → tidur; dialihkan ke host yang sama → bukan tidur (node 7, 8, 9 benar)', async () => {
    pasang({ redirected: true, url: 'https://huggingface.co/spaces/nama/naravisi', body: { x: 1 } });
    assert.deepEqual(await apiFetch('/me'), { ulang: true });
    assert.equal(tidur, 1);
    tidur = 0;
    pasang({ redirected: true, url: 'https://nama-naravisi.hf.space/api/v1/me', body: { sama: true } });
    assert.deepEqual(await apiFetch('/me'), { sama: true });
    assert.equal(tidur, 0);
  });

  test('jalur 6: dialihkan tetapi url kosong → bukan tidur (node 8 salah)', async () => {
    pasang({ redirected: true, url: '', body: { x: 2 } });
    assert.deepEqual(await apiFetch('/me'), { x: 2 });
    assert.equal(tidur, 0);
  });

  test('jalur 7: dialihkan ke url tidak sah → catch → bukan tidur (node 9 galat)', async () => {
    pasang({ redirected: true, url: 'bukan url', body: { x: 3 } });
    assert.deepEqual(await apiFetch('/me'), { x: 3 });
    assert.equal(tidur, 0);
  });

  test('jalur 8: server lokal (bisaTidur salah) tidak tersambung → bukan tidur, langsung BACKEND_UNREACHABLE (node 1 benar)', async () => {
    store.sync.apiBase = 'http://localhost:3000/api/v1';
    pasang('putus');
    await assert.rejects(apiFetch('/me'), (e) => e.code === 'BACKEND_UNREACHABLE');
    assert.equal(tidur, 0);
  });

  test('jalur 9: Render (*.onrender.com) menjawab HTML 200 "loading" → tidur (node 5 & 6 benar)', async () => {
    store.sync.apiBase = 'https://naravisi.onrender.com/api/v1';
    pasang({ status: 200 }); // body undefined = bukan JSON
    assert.deepEqual(await apiFetch('/me'), { ulang: true });
    assert.equal(tidur, 1);
  });

  test('jalur 10: domain lain menjawab HTML 200 → bukan tidur (node 5 salah) → B-03 BAD_RESPONSE', async () => {
    store.sync.apiBase = 'https://contoh-lain.id/api/v1';
    pasang({ status: 200 });
    await assert.rejects(apiFetch('/me'), (e) => e.code === 'BAD_RESPONSE' && /bukan server NaraVisi/.test(e.message));
    assert.equal(tidur, 0);
  });
});

describe('WB F10 tungguServerBangun — jalur dasar (V(G) = 5)', () => {
  const RENDER = 'https://naravisi.onrender.com/api/v1';
  /** /health menjawab sehat mulai panggilan ke-`sehatKe` (Infinity = tidak pernah). */
  function health(sehatKe) {
    let n = 0;
    globalThis.fetch = async () => ((n += 1) >= sehatKe ? resp({ body: { status: 'ok' } }) : resp({ status: 503 }));
    return () => n;
  }

  test('jalur 1: umumkan, pembaca berhasil, sehat pada cek pertama → true (node 1 benar, node 2 berhasil, node 3 benar)', async () => {
    const n = health(1);
    assert.equal(await tungguServerBangun(RENDER), true);
    assert.equal(tidur, 1); // onWaking tidak diberikan → pembaca bawaan (setWakeNotifier) yang dipakai
    assert.equal(n(), 1);
  });

  test('jalur 2: umumkan = false → tidak membacakan (node 1 salah)', async () => {
    health(1);
    assert.equal(await tungguServerBangun(RENDER, { umumkan: false }), true);
    assert.equal(tidur, 0);
  });

  test('jalur 3: pembaca pesan melempar galat → ditelan, tetap menunggu (node 2 galat)', async () => {
    health(1);
    assert.equal(await tungguServerBangun(RENDER, { onWaking: async () => { throw new Error('tab ditutup'); } }), true);
  });

  test('jalur 4: belum sehat, masih ada waktu → jeda lalu cek lagi (node 3 salah, node 4 salah)', async () => {
    const n = health(3);
    assert.equal(await tungguServerBangun(RENDER, { onWaking: null }), true);
    assert.equal(n(), 3);
  });

  test('jalur 5: tidak pernah sehat, batas terlewati → SERVER_STARTING (node 4 benar)', async () => {
    health(Infinity);
    await assert.rejects(tungguServerBangun(RENDER, { onWaking: null, batas: Date.now() + 25 }), (e) => e.code === 'SERVER_STARTING');
  });

  test('tambahan (pemilih nilai ?:, bukan node): onWaking diberikan → pembaca itu yang dipakai', async () => {
    const ucap = [];
    health(1);
    await tungguServerBangun(RENDER, { onWaking: async (t) => ucap.push(t) });
    assert.deepEqual(ucap, [WAKE_TEXT]);
    assert.equal(tidur, 0);
  });
});
