// NaraVisi · e2e/unit/whitebox-server.test.mjs
// Fungsi   : Tes white box F8 tandaServerTidur (extension/shared/config.js) lewat apiFetch: setiap jalur dasar
//            (V(G) = 7) dijalankan dengan Response tiruan. Lihat docs/testing/WHITEBOX_NaraVisi.md bagian F8.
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

const { apiFetch, setWakeNotifier, WAKE } = await import('../../extension/shared/config.js');
WAKE.maxMs = 60;
WAKE.intervalMs = 10;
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

describe('WB F8 tandaServerTidur — jalur dasar (V(G) = 7)', () => {
  test('jalur 1: tidak tersambung (res = null) → tidur (node 1 benar)', async () => {
    pasang('putus');
    assert.deepEqual(await apiFetch('/me'), { ulang: true });
    assert.equal(tidur, 1);
  });

  test('jalur 2: 503 tanpa kode NaraVisi → tidur (node 2 & 3 benar)', async () => {
    pasang({ status: 503 });
    assert.deepEqual(await apiFetch('/me'), { ulang: true });
    assert.equal(tidur, 1);
  });

  test('jalur 3: 503 DENGAN kode NaraVisi, tidak dialihkan → bukan tidur (node 3 salah, node 4 salah)', async () => {
    pasang({ status: 503, body: { error: { code: 'AI_UNAVAILABLE', message: 'AI mati.' } } });
    await assert.rejects(apiFetch('/me'), (e) => e.code === 'AI_UNAVAILABLE');
    assert.equal(tidur, 0);
  });

  test('jalur 4: 200 JSON biasa, tidak dialihkan → bukan tidur (node 2 salah, node 4 salah)', async () => {
    pasang({ body: { nama: 'Rina' } });
    assert.deepEqual(await apiFetch('/me'), { nama: 'Rina' });
    assert.equal(tidur, 0);
  });

  test('jalur 5: dialihkan ke host lain → tidur; dialihkan ke host yang sama → bukan tidur (node 4, 5 benar)', async () => {
    pasang({ redirected: true, url: 'https://huggingface.co/spaces/nama/naravisi', body: { x: 1 } });
    assert.deepEqual(await apiFetch('/me'), { ulang: true });
    assert.equal(tidur, 1);
    tidur = 0;
    pasang({ redirected: true, url: 'https://nama-naravisi.hf.space/api/v1/me', body: { sama: true } });
    assert.deepEqual(await apiFetch('/me'), { sama: true });
    assert.equal(tidur, 0);
  });

  test('jalur 6: dialihkan tetapi url kosong → bukan tidur (node 5 salah)', async () => {
    pasang({ redirected: true, url: '', body: { x: 2 } });
    assert.deepEqual(await apiFetch('/me'), { x: 2 });
    assert.equal(tidur, 0);
  });

  test('jalur 7: dialihkan ke url tidak sah → catch → bukan tidur (node 6)', async () => {
    pasang({ redirected: true, url: 'bukan url', body: { x: 3 } });
    assert.deepEqual(await apiFetch('/me'), { x: 3 });
    assert.equal(tidur, 0);
  });
});
