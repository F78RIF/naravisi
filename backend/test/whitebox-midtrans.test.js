// NaraVisi · backend/test/whitebox-midtrans.test.js
// Fungsi   : Tes jalur dasar (basis path) White Box F14 — paymentService.create (membuat transaksi Premium, cabang
//            Midtrans). V(G) = 4: M1..M4. M4 mereproduksi temuan uji manual 1 Des 2026: server key Production dipakai
//            terhadap Midtrans Sandbox → Snap menolak (401) → transaksi "gagal", 502, akun tetap Gratis.
// Kebutuhan: RF-24, RF-25
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createMidtransClient } from '../src/services/midtransClient.js';
import { startTestApp } from './support/testApp.js';

const KEY = 'SB-Mid-server-UJI';
const json = (status, body) => ({ status, ok: status < 300, json: async () => body });
const statusTransaksi = async (app, orderId) =>
  (await app.db.get('SELECT status_pembayaran FROM transaksi WHERE order_id = ?', [orderId]))?.status_pembayaran;

// [RF-25] Pembayaran & aktivasi Premium — diuji: jalur dasar F14 pembuatan transaksi Midtrans
describe('WB F14 — paymentService.create (simulasi / Midtrans Sandbox)', () => {
  let sim;
  let sb;
  before(async () => {
    sim = await startTestApp();
    sb = await startTestApp({ midtransKey: KEY });
  });
  after(async () => {
    await sim.close();
    await sb.close();
  });

  it('M1: paket tidak ada → 404, tidak ada transaksi dibuat', async () => {
    const u = await sb.register();
    const r = await sb.api('POST', '/api/v1/payments', { token: u.token, body: { paket_id: 9999 } });
    assert.equal(r.status, 404);
    assert.equal(sb.mtHttp.created.length, 0, 'Midtrans tidak dipanggil');
    assert.equal((await sb.db.get('SELECT COUNT(*) AS n FROM transaksi')).n, 0);
  });

  it('M2: mode simulasi (tanpa server key) → 201, halaman SIMULASI, transaksi "menunggu"', async () => {
    const u = await sim.register();
    const r = await sim.api('POST', '/api/v1/payments', { token: u.token, body: { paket_id: 1 } });
    assert.equal(r.status, 201);
    assert.equal(r.body.mode_pembayaran, 'simulasi');
    assert.match(r.body.redirect_url, /\/pay\/simulate\//);
    assert.equal(r.body.snap_token, null);
    assert.equal(await statusTransaksi(sim, r.body.order_id), 'menunggu');
  });

  it('M3: Sandbox, Snap 201 → 201, redirect ke app.sandbox.midtrans.com, transaksi "menunggu"', async () => {
    const u = await sb.register();
    const r = await sb.api('POST', '/api/v1/payments', { token: u.token, body: { paket_id: 1 } });
    assert.equal(r.status, 201);
    assert.equal(r.body.mode_pembayaran, 'sandbox');
    assert.match(r.body.redirect_url, /^https:\/\/app\.sandbox\.midtrans\.com\//);
    assert.equal(r.body.snap_token, 'tok-123');
    assert.equal(await statusTransaksi(sb, r.body.order_id), 'menunggu');
  });

  it('M4: Sandbox, Snap 401 (server key Production di Sandbox) → 502 PAYMENT_GATEWAY_ERROR, transaksi "gagal", tetap Gratis', async () => {
    const u = await sb.register();
    sb.mtHttp.snapGagal = () => json(401, {
      error_messages: ['Access denied due to unauthorized transaction, please check client or server key'],
    });
    try {
      const r = await sb.api('POST', '/api/v1/payments', { token: u.token, body: { paket_id: 1 } });
      assert.equal(r.status, 502);
      assert.equal(r.body.error.code, 'PAYMENT_GATEWAY_ERROR');
      assert.doesNotMatch(JSON.stringify(r.body), /SB-Mid-server|Mid-server/, 'server key tidak bocor di respons');
      const row = await sb.db.get('SELECT order_id, status_pembayaran FROM transaksi ORDER BY transaksi_id DESC LIMIT 1');
      assert.equal(row.status_pembayaran, 'gagal');
      assert.equal((await sb.api('GET', '/api/v1/me', { token: u.token })).body.jenis_pengguna, 'Gratis');
    } finally {
      sb.mtHttp.snapGagal = null;
    }
  });
});

// [RF-25] Pembayaran & aktivasi Premium — diuji: semua cara Snap gagal berujung PAYMENT_GATEWAY_ERROR (sisi M4)
describe('WB F14 — midtransClient.createTransaction: variasi kegagalan Snap', () => {
  const args = { orderId: 'NV-1', amount: 15000, itemName: 'NaraVisi Premium Bulanan', itemId: 1, customer: { nama: 'Sari', email: 's@contoh.id' }, finishUrl: 'https://x/pay/finish' };
  const klien = (fetchImpl) => createMidtransClient({ serverKey: KEY, isProduction: false, fetchImpl });

  for (const [nama, fetchImpl] of [
    ['401 kunci salah lingkungan', async () => json(401, { error_messages: ['Access denied'] })],
    ['jaringan putus / timeout', async () => { throw new TypeError('fetch failed'); }],
    ['201 tanpa redirect_url', async () => json(201, { token: 't' })],
    ['500 dari Midtrans', async () => json(500, null)],
  ]) {
    it(`${nama} → PAYMENT_GATEWAY_ERROR 502`, async () => {
      await assert.rejects(klien(fetchImpl).createTransaction(args), (e) => e.code === 'PAYMENT_GATEWAY_ERROR' && e.status === 502);
    });
  }

  it('Sandbox memakai app.sandbox.midtrans.com, bukan app.midtrans.com', async () => {
    let url;
    await klien(async (u) => { url = u; return json(201, { token: 't', redirect_url: 'https://app.sandbox.midtrans.com/r' }); }).createTransaction(args);
    assert.equal(url, 'https://app.sandbox.midtrans.com/snap/v1/transactions');
  });
});
