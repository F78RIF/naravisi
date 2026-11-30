// Ringkasan pemakaian di Dashboard Admin (bukti aplikasi dipakai setelah deploy): angka agregat tanpa data pribadi.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { fakeAi, startTestApp } from './support/testApp.js';

describe('Admin: ringkasan pemakaian (bukti aplikasi dipakai)', () => {
  let app;
  let adminToken;
  before(async () => {
    app = await startTestApp();
    adminToken = await app.loginAdmin();
  });
  after(() => app.close());

  it('hanya Admin; pengguna biasa 403, tanpa token 401', async () => {
    const u = await app.register();
    assert.equal((await app.api('GET', '/api/v1/admin/stats', { token: u.token })).status, 403);
    assert.equal((await app.api('GET', '/api/v1/admin/stats')).status, 401);
  });

  it('jumlah pengguna & deskripsi per hari (WITA) dihitung benar; deskripsi gagal tidak terhitung', async () => {
    const a = await app.register();
    const b = await app.register();
    // hari ini (fakeClock 2026-10-08 11.00 WITA): a 2 deskripsi, b 1 deskripsi, 1 gagal
    assert.equal((await app.describe(a.token)).status, 201);
    assert.equal((await app.describe(a.token)).status, 201);
    assert.equal((await app.describe(b.token)).status, 201);
    app.ai.fail = fakeAi.unavailable();
    assert.equal((await app.describe(b.token)).status, 503);
    app.ai.fail = null;
    // besok: a 1 deskripsi, 1 pendaftar baru
    app.clock.advanceDays(1);
    assert.equal((await app.describe(a.token)).status, 201);
    await app.register();

    const res = await app.api('GET', '/api/v1/admin/stats?hari=3', { token: adminToken });
    assert.equal(res.status, 200);
    const s = res.body;
    assert.equal(s.hari, 3);
    assert.equal(s.zona_waktu, 'Asia/Makassar');
    assert.equal(s.total_pengguna, 4); // 4 akun pengguna (Admin tidak dihitung)
    assert.equal(s.pengguna_aktif, 4);
    assert.equal(s.pengguna_premium, 0);
    assert.equal(s.total_deskripsi, 4);
    assert.deepEqual(s.per_hari.map((d) => d.tanggal), ['2026-10-07', '2026-10-08', '2026-10-09']);
    assert.deepEqual(s.per_hari.map((d) => d.deskripsi), [0, 3, 1]);
    assert.deepEqual(s.per_hari.map((d) => d.pemakai), [0, 2, 1]);
    assert.deepEqual(s.per_hari.map((d) => d.pendaftar_baru), [0, 3, 1]);
  });

  it('tanpa data pribadi: tidak ada nama, email, URL, atau isi deskripsi di respons', async () => {
    const res = await app.api('GET', '/api/v1/admin/stats', { token: adminToken });
    assert.equal(res.status, 200);
    assert.equal(res.body.per_hari.length, 14); // bawaan 14 hari
    const json = JSON.stringify(res.body);
    assert.doesNotMatch(json, /@uji\.id|Pengguna \d|berita\.id|kucing/);
    for (const d of res.body.per_hari) assert.deepEqual(Object.keys(d).sort(), ['deskripsi', 'pemakai', 'pendaftar_baru', 'tanggal']);
  });

  it('batas nilai hari: 1 dan 90 diterima; 0, 91, "abc" ditolak 400', async () => {
    for (const ok of [1, 90]) {
      const r = await app.api('GET', `/api/v1/admin/stats?hari=${ok}`, { token: adminToken });
      assert.equal(r.status, 200);
      assert.equal(r.body.per_hari.length, ok);
    }
    for (const bad of ['0', '91', 'abc', '2.5']) {
      const r = await app.api('GET', `/api/v1/admin/stats?hari=${bad}`, { token: adminToken });
      assert.equal(r.status, 400, bad);
      assert.equal(r.body.error.details.field, 'hari');
    }
  });
});
