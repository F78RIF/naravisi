// NaraVisi · e2e/unit/izin-situs.test.mjs
// Fungsi   : Tes extension/shared/izin-situs.js: "<all_urls>" opsional (paket toko) → diminta lewat chrome.permissions;
//            wajib (ZIP Releases/pengembangan) → langsung diizinkan tanpa dialog; galat API → dianggap tidak diizinkan.
// Pemakaian: cd e2e && npm run test:unit

import assert from 'node:assert/strict';
import { test } from 'node:test';

function chromeTiruan(manifest, { punya = false, beri = true, galat = false } = {}) {
  const panggilan = [];
  globalThis.chrome = {
    runtime: { getManifest: () => manifest },
    permissions: {
      contains: async (p) => { panggilan.push(['contains', p]); if (galat) throw new Error('x'); return punya; },
      request: async (p) => { panggilan.push(['request', p]); if (galat) throw new Error('x'); return beri; },
    },
  };
  return panggilan;
}

const { izinSitusOpsional, mintaIzinSitus, punyaIzinSitus } = await import('../../extension/shared/izin-situs.js');
const WAJIB = { host_permissions: ['<all_urls>'] };
const OPSIONAL = { optional_host_permissions: ['<all_urls>'] };

test('izin wajib di manifest (ZIP Releases): diizinkan tanpa dialog', async () => {
  const p = chromeTiruan(WAJIB);
  assert.equal(izinSitusOpsional(), false);
  assert.equal(await punyaIzinSitus(), true);
  assert.equal(await mintaIzinSitus(), true);
  assert.deepEqual(p, []); // chrome.permissions tidak disentuh
});

test('izin opsional (paket toko): diminta lewat chrome.permissions.request untuk <all_urls>', async () => {
  const p = chromeTiruan(OPSIONAL, { punya: false, beri: true });
  assert.equal(izinSitusOpsional(), true);
  assert.equal(await punyaIzinSitus(), false);
  assert.equal(await mintaIzinSitus(), true);
  assert.deepEqual(p.at(-1), ['request', { origins: ['<all_urls>'] }]);
  chromeTiruan(OPSIONAL, { beri: false });
  assert.equal(await mintaIzinSitus(), false);
});

test('galat chrome.permissions → dianggap tidak diizinkan (tidak melempar)', async () => {
  chromeTiruan(OPSIONAL, { galat: true });
  assert.equal(await punyaIzinSitus(), false);
  assert.equal(await mintaIzinSitus(), false);
});
