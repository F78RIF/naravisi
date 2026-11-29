// Tes jalur dasar (basis path) White Box — docs/testing/WHITEBOX_NaraVisi.md bagian F1..F5.
// Setiap `it` = satu jalur independen pada flow graph fungsi tersebut. Hanya menguji; kode aplikasi tidak diubah.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { decodeImagePayload } from '../src/lib/image.js';
import { createPaymentService } from '../src/services/paymentService.js';
import { createQuotaService } from '../src/services/quotaService.js';
import { ADMIN, PNG_1PX, startTestApp } from './support/testApp.js';

// ---------------------------------------------------------------------------------------------------------------
describe('WB F1 accountService.login — jalur dasar (V(G) = 6)', () => {
  let app;
  let login;
  before(async () => {
    app = await startTestApp();
    login = (body, ip = '10.0.0.1') => app.services.accounts.login(body, { ip });
  });
  after(() => app.close());

  it('jalur 1: kata sandi kosong → 400 VALIDATION_ERROR (node 2 benar)', async () => {
    await assert.rejects(login({ email: 'a@b.id', kata_sandi: '' }), { code: 'VALIDATION_ERROR', status: 400 });
  });

  it('jalur 2: sedang dikunci (10 gagal) → 429 TOO_MANY_ATTEMPTS walau sandi benar (node 5 benar)', async () => {
    const u = await app.register();
    for (let i = 0; i < 10; i++) await assert.rejects(login({ email: u.email, kata_sandi: 'salah-terus' }, '10.0.0.2'));
    await assert.rejects(login({ email: u.email, kata_sandi: u.password }, '10.0.0.2'), { code: 'TOO_MANY_ATTEMPTS', status: 429 });
  });

  it('jalur 3: email tidak terdaftar → 401 INVALID_CREDENTIALS (node 8 benar)', async () => {
    await assert.rejects(login({ email: 'tidakada@uji.id', kata_sandi: 'sandiku123' }), { code: 'INVALID_CREDENTIALS', status: 401 });
  });

  it('jalur 4: email ada, sandi salah → 401 INVALID_CREDENTIALS (node 8 salah, node 9 benar)', async () => {
    const u = await app.register();
    await assert.rejects(login({ email: u.email, kata_sandi: 'bukan-sandinya' }), { code: 'INVALID_CREDENTIALS' });
  });

  it('jalur 5: sandi benar, akun nonaktif → 403 ACCOUNT_DISABLED (node 12 benar)', async () => {
    const u = await app.register();
    await app.db.run("UPDATE users SET status_akun = 'nonaktif' WHERE user_id = ?", [u.user.user_id]);
    await assert.rejects(login({ email: u.email, kata_sandi: u.password }), { code: 'ACCOUNT_DISABLED', status: 403 });
  });

  it('jalur 6: sandi benar, akun aktif → token + profil (node 12 salah)', async () => {
    const r = await login({ email: ADMIN.email, kata_sandi: ADMIN.password });
    assert.equal(typeof r.token, 'string');
    assert.equal(r.token.split('.').length, 3);
    assert.equal(r.user.email, ADMIN.email);
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('WB F2 decodeImagePayload — jalur dasar (V(G) = 15)', () => {
  const MAX = 5 * 1024 * 1024;
  const dec = (input, maxBytes = MAX) => decodeImagePayload(input, { maxBytes });
  const b64 = (s) => Buffer.from(s).toString('base64');

  it('jalur 1–3: undefined / null / "" → IMAGE_MISSING (node 1, 2, 3 benar)', () => {
    for (const input of [undefined, null, '']) assert.throws(() => dec(input), { code: 'IMAGE_MISSING' }, String(input));
  });
  it('jalur 4: bukan string → IMAGE_INVALID (node 5 benar)', () => {
    assert.throws(() => dec(12345), { code: 'IMAGE_INVALID' });
  });
  it('jalur 5: perkiraan ukuran dari panjang base64 > batas + 3 → IMAGE_TOO_LARGE tanpa decode (node 12 benar)', () => {
    assert.throws(() => dec('A'.repeat(20), 10), { code: 'IMAGE_TOO_LARGE' });
  });
  it('jalur 6: hanya spasi → panjang 0 → IMAGE_INVALID (node 14 benar)', () => {
    assert.throws(() => dec('   '), { code: 'IMAGE_INVALID' });
  });
  it('jalur 7: panjang bukan kelipatan 4 → IMAGE_INVALID (node 15 benar)', () => {
    assert.throws(() => dec('abc'), { code: 'IMAGE_INVALID' });
  });
  it('jalur 8: karakter di luar alfabet base64 → IMAGE_INVALID (node 16 benar)', () => {
    assert.throws(() => dec('ab!d'), { code: 'IMAGE_INVALID' });
  });
  it('jalur 10: lolos perkiraan tetapi byte hasil decode > batas → IMAGE_TOO_LARGE (node 20 benar)', () => {
    // 16 karakter tanpa padding = 12 byte; perkiraan 12 ≤ 10 + 3 sehingga lolos node 12, lalu ditolak di node 20.
    assert.throws(() => dec(b64('123456789012'), 10), { code: 'IMAGE_TOO_LARGE' });
  });
  it('jalur 11: base64 sah tetapi bukan gambar → IMAGE_UNSUPPORTED (node 22 benar)', () => {
    assert.throws(() => dec(b64('hello world!')), { code: 'IMAGE_UNSUPPORTED' });
  });
  it('jalur 12: base64 PNG murni → { buffer, mime: image/png } (node 7 salah, node 22 salah)', () => {
    assert.equal(dec(PNG_1PX).mime, 'image/png');
  });
  it('jalur 13: data URL tanpa koma → IMAGE_INVALID (node 8 benar)', () => {
    assert.throws(() => dec('data:image/png;base64'), { code: 'IMAGE_INVALID' });
  });
  it('jalur 14: data URL tanpa ";base64" → IMAGE_INVALID (node 9 benar)', () => {
    assert.throws(() => dec(`data:image/png,${PNG_1PX}`), { code: 'IMAGE_INVALID' });
  });
  it('jalur 15: data URL sah → prefiks dibuang, PNG dikenali (node 7, 8, 9 ke cabang lanjut)', () => {
    const r = dec(`data:image/png;base64,${PNG_1PX}`);
    assert.equal(r.mime, 'image/png');
    assert.equal(r.base64, PNG_1PX);
  });
  it('jalur 9 (tidak layak/infeasible): base64 sah dan tidak kosong tidak pernah menghasilkan 0 byte', () => {
    // Semua string 4 karakter yang lolos node 14–16 (≤ 2 tanda "=") selalu menghasilkan ≥ 1 byte,
    // jadi node 18 tidak pernah benar. Diuji pada contoh-contoh terpendek yang mungkin.
    for (const s of ['AA==', 'AAA=', 'AAAA', '+/==']) assert.ok(Buffer.from(s, 'base64').length >= 1, s);
  });
});

// ---------------------------------------------------------------------------------------------------------------
/** Basis data palsu yang menjawab sesuai skenario, untuk menjangkau cabang balapan/galat yang sulit dipicu lewat API. */
function fakeQuotaDb({ updates, exists = null, insert = 'ok' }) {
  const calls = [];
  return {
    calls,
    async run(sql) {
      calls.push(sql.split(' ')[0]);
      if (sql.startsWith('UPDATE')) return { changes: updates.shift() ?? 0 };
      if (sql.startsWith('INSERT')) {
        if (insert === 'ok') return { changes: 1 };
        const err = new Error(insert === 'duplicate' ? 'Duplicate entry' : 'disk penuh');
        if (insert === 'duplicate') err.isDuplicate = true;
        throw err;
      }
      return { changes: 0 };
    },
    async get() {
      calls.push('SELECT');
      return exists;
    },
  };
}
const quotaWith = (db) =>
  createQuotaService({ db, config: { freeDailyQuota: 10 }, subscriptions: { today: () => '2026-11-29' } });

describe('WB F3 quotaService.increment (lewat reserve) — jalur dasar (V(G) = 5)', () => {
  it('jalur 1: baris hari ini ada & belum penuh → UPDATE berhasil, kuota dipesan (node 2 benar)', async () => {
    const db = fakeQuotaDb({ updates: [1] });
    const r = await quotaWith(db).reserve(7, false);
    assert.equal(r.date, '2026-11-29');
    assert.deepEqual(db.calls, ['UPDATE']);
  });

  it('jalur 2: baris ada tetapi sudah 10 → QUOTA_EXCEEDED (node 4 benar)', async () => {
    const db = fakeQuotaDb({ updates: [0], exists: { kuota_id: 1 } });
    await assert.rejects(quotaWith(db).reserve(7, false), { code: 'QUOTA_EXCEEDED', status: 429 });
    assert.deepEqual(db.calls, ['UPDATE', 'SELECT']);
  });

  it('jalur 3: permintaan pertama hari itu → INSERT baris baru (node 6 tanpa galat)', async () => {
    const db = fakeQuotaDb({ updates: [0] });
    await quotaWith(db).reserve(7, false);
    assert.deepEqual(db.calls, ['UPDATE', 'SELECT', 'INSERT']);
  });

  it('jalur 4: INSERT gagal bukan karena duplikat → galat diteruskan (node 8 benar)', async () => {
    const db = fakeQuotaDb({ updates: [0], insert: 'error' });
    await assert.rejects(quotaWith(db).reserve(7, false), /disk penuh/);
  });

  it('jalur 5: balapan — permintaan lain membuat baris lebih dulu (duplikat) → UPDATE diulang sekali (node 8 salah)', async () => {
    const ok = fakeQuotaDb({ updates: [0, 1], insert: 'duplicate' });
    await quotaWith(ok).reserve(7, false);
    assert.deepEqual(ok.calls, ['UPDATE', 'SELECT', 'INSERT', 'UPDATE']);
    // Nilai balik node 10 = (retry.changes === 1): bila ulangan juga 0, kuota dianggap habis.
    const full = fakeQuotaDb({ updates: [0, 0], insert: 'duplicate' });
    await assert.rejects(quotaWith(full).reserve(7, false), { code: 'QUOTA_EXCEEDED' });
  });

  it('pelengkap: release() mengembalikan kuota sekali saja walau dipanggil dua kali', async () => {
    const db = fakeQuotaDb({ updates: [1, 1, 1] });
    const r = await quotaWith(db).reserve(7, false);
    await r.release();
    await r.release();
    assert.deepEqual(db.calls, ['UPDATE', 'UPDATE']);
  });
});

// ---------------------------------------------------------------------------------------------------------------
const TRX = { order_id: 'NV-1-A', jumlah: 15000 };
const notif = (extra = {}) => ({ order_id: 'NV-1-A', gross_amount: '15000.00', transaction_status: 'settlement', ...extra });

/** paymentService dengan dependensi palsu; `applied` mencatat pemanggilan applyStatus (lewat db.transaction). */
function paymentWith({ enabled = true, signature = true, trx = TRX, status = notif() } = {}) {
  const applied = [];
  const tx = {
    async get() {
      return { ...trx, status_pembayaran: 'menunggu', user_id: 3, paket_id: 1, durasi_hari: 30, transaksi_id: 9 };
    },
    async run(sql, params) {
      applied.push(params[0]);
      return { changes: 1 };
    },
  };
  const db = { get: async () => trx, transaction: (fn) => fn(tx) };
  const midtrans = { enabled, verifySignature: () => signature, getStatus: async () => status };
  const svc = createPaymentService({
    db,
    config: { midtrans: { isProduction: false } },
    clock: { now: () => new Date('2026-11-29T03:00:00Z') },
    subscriptions: { activate: async () => applied.push('aktivasi') },
    midtrans,
  });
  return { svc, applied };
}

describe('WB F4 paymentService.handleNotification — jalur dasar (V(G) = 9)', () => {
  it('jalur 1: mode simulasi (Midtrans tidak aktif) → 403 FORBIDDEN', async () => {
    await assert.rejects(paymentWith({ enabled: false }).svc.handleNotification(notif()), { code: 'FORBIDDEN', status: 403 });
  });
  it('jalur 2: tanda tangan salah → 403 INVALID_SIGNATURE', async () => {
    await assert.rejects(paymentWith({ signature: false }).svc.handleNotification(notif()), { code: 'INVALID_SIGNATURE', status: 403 });
  });
  it('jalur 3: order_id tidak ada di database → 404', async () => {
    await assert.rejects(paymentWith({ trx: null }).svc.handleNotification(notif()), { code: 'NOT_FOUND', status: 404 });
  });
  it('jalur 4: nominal notifikasi ≠ database → 400 PAYMENT_MISMATCH, Status API tidak dipanggil', async () => {
    const { svc, applied } = paymentWith();
    await assert.rejects(svc.handleNotification(notif({ gross_amount: '1000.00' })), { code: 'PAYMENT_MISMATCH' });
    assert.deepEqual(applied, []);
  });
  it('jalur 5: status notifikasi tidak dikenal → diterima tetapi diabaikan', async () => {
    const { svc, applied } = paymentWith();
    assert.deepEqual(await svc.handleNotification(notif({ transaction_status: 'authorize' })), { diterima: true, diabaikan: true });
    assert.deepEqual(applied, []);
  });
  it('jalur 6: Status API tidak mengenal transaksi → 409 PAYMENT_UNCONFIRMED', async () => {
    await assert.rejects(paymentWith({ status: null }).svc.handleNotification(notif()), { code: 'PAYMENT_UNCONFIRMED', status: 409 });
  });
  it('jalur 7: nominal Status API ≠ database → 400 PAYMENT_MISMATCH', async () => {
    const { svc, applied } = paymentWith({ status: notif({ gross_amount: '5000.00' }) });
    await assert.rejects(svc.handleNotification(notif()), { code: 'PAYMENT_MISMATCH' });
    assert.deepEqual(applied, []);
  });
  it('jalur 8: status dari Status API tidak dikenal → diterima tetapi diabaikan', async () => {
    const { svc, applied } = paymentWith({ status: notif({ transaction_status: 'refund' }) });
    assert.deepEqual(await svc.handleNotification(notif()), { diterima: true, diabaikan: true });
    assert.deepEqual(applied, []);
  });
  it('jalur 9: semua lapis cocok → status dari Status API diterapkan (settlement → berhasil + aktivasi)', async () => {
    const { svc, applied } = paymentWith();
    assert.deepEqual(await svc.handleNotification(notif()), { diterima: true, status_pembayaran: 'berhasil' });
    assert.ok(applied.includes('aktivasi'));
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('WB F5 adminService.deleteUser + assertNotLastAdmin — jalur dasar (V(G) = 7)', () => {
  let app;
  let adminId;
  before(async () => {
    app = await startTestApp();
    adminId = Number((await app.db.get('SELECT user_id FROM users WHERE email = ?', [ADMIN.email])).user_id);
  });
  after(() => app.close());

  const del = (actor, target, email) => app.services.admin.deleteUser(actor, target, { konfirmasi_email: email });
  const exists = async (id) => Boolean(await app.db.get('SELECT user_id FROM users WHERE user_id = ?', [id]));
  async function newAdmin(email) {
    const u = await app.register({ email });
    await app.db.run("UPDATE users SET peran = 'admin' WHERE user_id = ?", [u.user.user_id]);
    return Number(u.user.user_id);
  }

  it('jalur 1: menghapus diri sendiri → 400 (node 1 benar)', async () => {
    await assert.rejects(del(adminId, adminId, ADMIN.email), { code: 'VALIDATION_ERROR', status: 400 });
  });
  it('jalur 2: pengguna tidak ada → 404 (node 3 benar)', async () => {
    await assert.rejects(del(adminId, 987654, 'x@uji.id'), { code: 'NOT_FOUND', status: 404 });
  });
  it('jalur 3: konfirmasi email kosong → 400, data tetap (node 5 benar)', async () => {
    const u = await app.register();
    await assert.rejects(del(adminId, u.user.user_id, '   '), { code: 'VALIDATION_ERROR' });
    assert.ok(await exists(u.user.user_id));
  });
  it('jalur 4: konfirmasi email salah → 400, data tetap (node 7 benar)', async () => {
    const u = await app.register();
    await assert.rejects(del(adminId, u.user.user_id, 'orang.lain@uji.id'), { code: 'VALIDATION_ERROR' });
    assert.ok(await exists(u.user.user_id));
  });
  it('jalur 5: target pengguna biasa (bukan Admin aktif) → terhapus (node 8 salah)', async () => {
    const u = await app.register();
    const r = await del(adminId, u.user.user_id, u.email.toUpperCase()); // huruf besar/kecil diabaikan
    assert.equal(r.dihapus, true);
    assert.equal(await exists(u.user.user_id), false);
  });
  it('jalur 6: target Admin, masih ada Admin aktif lain → terhapus (node 8 benar, node 9 salah)', async () => {
    const id = await newAdmin('admin.dua@uji.id');
    assert.equal((await del(adminId, id, 'admin.dua@uji.id')).dihapus, true);
  });
  it('jalur 7: target Admin aktif terakhir → 409 LAST_ADMIN, tidak terhapus (node 9 benar)', async () => {
    // Pelaku 999999 = Admin yang sudah tidak ada (satu-satunya cara Admin terakhir menjadi target, lihat B:premiumAdmin).
    await assert.rejects(del(999999, adminId, ADMIN.email), { code: 'LAST_ADMIN', status: 409 });
    assert.ok(await exists(adminId));
  });
});
