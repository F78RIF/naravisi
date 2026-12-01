// Tes jalur dasar (basis path) White Box — docs/testing/WHITEBOX_NaraVisi.md bagian F11:
// bagian cache di descriptionService.describe (baris 61–76). V(G) = 8: K1..K7 layak, K8 tidak layak.
// Dependensi (AI, kuota, riwayat) dipalsukan agar setiap jalur bisa dipaksa satu per satu.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDescriptionCache } from '../src/lib/descriptionCache.js';
import { Errors } from '../src/lib/errors.js';
import { createDescriptionService } from '../src/services/descriptionService.js';
import { PNG_1PX } from './support/testApp.js';

function siapkan({ cache = null, hasil = {}, gagal = null } = {}) {
  const jejak = { ai: 0, release: 0, simpan: 0 };
  const svc = createDescriptionService({
    aiClient: {
      async caption({ lang }) {
        jejak.ai += 1;
        if (gagal) throw gagal;
        return { text: 'Kucing di sofa.', lang, model: 'palsu', provider: 'gemini', fallback: false, ...hasil };
      },
    },
    maxImageBytes: 5 * 1024 * 1024,
    quota: {
      async reserve() {
        return { release: async () => { jejak.release += 1; } };
      },
      async summary() {
        return { terpakai: 1, batas: 10, sisa: 9 };
      },
    },
    history: { async save() { jejak.simpan += 1; return 1; } },
    subscriptions: { async isPremium() { return false; } },
    cache,
  });
  const panggil = () => svc.describe({ image_base64: PNG_1PX, lang: 'id' }, { id: 7, peran: 'pengguna' });
  return { svc, jejak, panggil };
}
const cacheBaru = () => createDescriptionCache({ maxEntries: 10, ttlMs: 60000 });

describe('WB F11 descriptionService.describe bagian cache — jalur dasar (V(G) = 8)', () => {
  it('K1: cache mati (node 2 salah) → AI dipanggil, tidak ada yang disimpan ke cache', async () => {
    const { jejak, panggil } = siapkan();
    const r = await panggil();
    assert.equal(r.cache, false);
    assert.equal(jejak.ai, 1);
    await panggil();
    assert.equal(jejak.ai, 2, 'tanpa cache gambar yang sama tetap memanggil AI');
  });

  it('K2: cache mati, AI gagal (node 9 benar) → kuota dikembalikan, galat diteruskan', async () => {
    const { jejak, panggil } = siapkan({ gagal: Errors.aiBusy() });
    await assert.rejects(panggil(), { code: 'AI_BUSY' });
    assert.equal(jejak.release, 1);
  });

  it('K3: cache hit (node 8 salah) → AI TIDAK dipanggil, riwayat tetap tersimpan', async () => {
    const cache = cacheBaru();
    const a = siapkan({ cache });
    await a.panggil();
    const b = siapkan({ cache });
    const r = await b.panggil();
    assert.equal(r.cache, true);
    assert.equal(b.jejak.ai, 0);
    assert.equal(b.jejak.simpan, 1);
  });

  it('K4: miss, AI berhasil tanpa cadangan (node 12 salah) → disimpan ke cache', async () => {
    const cache = cacheBaru();
    const { panggil } = siapkan({ cache });
    assert.equal((await panggil()).cache, false);
    assert.equal(cache.info().entri, 1);
  });

  it('K5: miss, cadangan OpenRouter (node 12 benar, node 13 salah) → disimpan ke cache', async () => {
    const cache = cacheBaru();
    const { panggil } = siapkan({ cache, hasil: { provider: 'openrouter', fallback: true } });
    await panggil();
    assert.equal(cache.info().entri, 1);
  });

  it('K6: miss, cadangan BLIP (node 13 benar) → TIDAK disimpan ke cache', async () => {
    const cache = cacheBaru();
    const { panggil } = siapkan({ cache, hasil: { provider: 'blip', fallback: true } });
    await panggil();
    assert.equal(cache.info().entri, 0);
  });

  it('K7: miss, AI gagal (node 9 benar) → kuota dikembalikan, galat tidak di-cache', async () => {
    const cache = cacheBaru();
    const { jejak, panggil } = siapkan({ cache, gagal: Errors.aiTimeout() });
    await assert.rejects(panggil(), { code: 'AI_TIMEOUT' });
    assert.equal(jejak.release, 1);
    assert.equal(cache.info().entri, 0);
  });
});
