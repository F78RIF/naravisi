// Uji nilai batas (Boundary Value Analysis) untuk dokumen Black Box: docs/testing/BLACKBOX_NaraVisi.md.
// Hanya menguji perilaku yang sudah ada; tidak ada kode aplikasi yang diubah.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { decodeImagePayload } from '../src/lib/image.js';
import { startTestApp } from './support/testApp.js';

const MAKS_GAMBAR = 3_000_000; // batas gambar 1.2.2 (body maks. 4 MiB, di bawah batas Vercel ±4,5 MB)
const MAKS_BODY = 4 * 1024 * 1024;

/** PNG "palsu" berukuran tepat n byte: 8 byte tanda tangan PNG + isian nol (cukup untuk pengecekan magic bytes). */
function pngOfSize(n) {
  const buf = Buffer.alloc(n);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf);
  return buf.toString('base64');
}

describe('BVA: kata sandi & email (RF-01)', () => {
  let app;
  before(async () => {
    app = await startTestApp();
  });
  after(() => app.close());

  const daftar = (email, kataSandi) =>
    app.api('POST', '/api/v1/auth/register', { body: { nama: 'Uji Batas', email, kata_sandi: kataSandi } });

  it('BVA-01: kata sandi 7 karakter ditolak, 8 karakter diterima', async () => {
    const tujuh = await daftar('tujuh@uji.id', '1234567');
    assert.equal(tujuh.status, 400);
    assert.equal(tujuh.body.error.code, 'VALIDATION_ERROR');
    assert.equal(tujuh.body.error.details.field, 'kata_sandi');
    const delapan = await daftar('delapan@uji.id', '12345678');
    assert.equal(delapan.status, 201);
  });

  it('BVA-02: kata sandi 72 karakter diterima, 73 karakter ditolak', async () => {
    assert.equal((await daftar('tujuhdua@uji.id', 'a'.repeat(72))).status, 201);
    const r = await daftar('tujuhtiga@uji.id', 'a'.repeat(73));
    assert.equal(r.status, 400);
    assert.equal(r.body.error.details.field, 'kata_sandi');
  });

  it('BVA-03: email tanpa domain / tanpa @ ditolak; email sama beda huruf besar → 409', async () => {
    for (const email of ['rina@', 'rina.contoh.id', 'rina@contoh', 'ri na@contoh.id']) {
      const r = await daftar(email, 'sandiku123');
      assert.equal(r.status, 400, email);
      assert.equal(r.body.error.details.field, 'email', email);
    }
    assert.equal((await daftar('Ganda@Uji.id', 'sandiku123')).status, 201);
    const dup = await daftar('ganda@uji.ID', 'sandiku123');
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'EMAIL_TAKEN');
  });
});

describe('BVA: kuota, riwayat, token (RF-09, RF-14, RNF-09)', () => {
  let app;
  before(async () => {
    app = await startTestApp();
  });
  after(() => app.close());

  const login = async (u) =>
    (await app.api('POST', '/api/v1/auth/login', { body: { email: u.email, kata_sandi: u.password } })).body.token;

  it('BVA-04: reset kuota tepat 00.00.00 WITA — 23.59.59 WITA masih ditolak, 00.00.00 WITA diterima', async () => {
    app.clock.set('2026-10-08T15:00:00Z'); // 23.00 WITA
    const u = await app.register();
    for (let i = 0; i < 10; i++) assert.equal((await app.describe(u.token)).status, 201);
    app.clock.set('2026-10-08T15:59:59Z'); // 23.59.59 WITA tanggal 8
    const masih = await app.describe(u.token);
    assert.equal(masih.status, 429);
    assert.equal(masih.body.error.code, 'QUOTA_EXCEEDED');
    app.clock.set('2026-10-08T16:00:00Z'); // 00.00.00 WITA tanggal 9
    const baru = await app.describe(u.token);
    assert.equal(baru.status, 201);
    assert.equal(baru.body.kuota.tanggal, '2026-10-09');
    assert.equal(baru.body.kuota.sisa, 9);
  });

  it('BVA-05: riwayat Gratis — umur 7 hari kurang 1 menit tampil, 7 hari lebih 1 menit tersembunyi', async () => {
    app.clock.set('2026-10-10T03:00:00Z');
    const u = await app.register();
    assert.equal((await app.describe(u.token, { page_url: 'https://batas.id' })).status, 201);

    app.clock.set('2026-10-17T02:59:00Z'); // 7 hari − 1 menit
    let res = await app.api('GET', '/api/v1/history', { token: await login(u) });
    assert.equal(res.body.total, 1);
    assert.equal(res.body.tersembunyi, 0);

    app.clock.set('2026-10-17T03:01:00Z'); // 7 hari + 1 menit (hari ke-8)
    res = await app.api('GET', '/api/v1/history', { token: await login(u) });
    assert.equal(res.body.total, 0);
    assert.equal(res.body.tersembunyi, 1);
  });

  it('BVA-06: token berlaku 7 hari — 1 detik sebelum habis diterima, tepat saat habis 401 SESSION_EXPIRED', async () => {
    app.clock.set('2026-10-20T03:00:00Z');
    const u = await app.register();
    app.clock.set('2026-10-27T02:59:59Z');
    assert.equal((await app.api('GET', '/api/v1/me', { token: u.token })).status, 200);
    app.clock.set('2026-10-27T03:00:00Z');
    const r = await app.api('GET', '/api/v1/me', { token: u.token });
    assert.equal(r.status, 401);
    assert.equal(r.body.error.code, 'SESSION_EXPIRED');
  });

  it('BVA-07: gambar tepat 3.000.000 byte diterima, +1 byte ditolak 413 tanpa memakai kuota', async () => {
    const u = await app.register();
    const pas = await app.describe(u.token, { image_base64: pngOfSize(MAKS_GAMBAR) });
    assert.equal(pas.status, 201);
    assert.equal(pas.body.image_bytes, MAKS_GAMBAR);
    const lebih = await app.describe(u.token, { image_base64: pngOfSize(MAKS_GAMBAR + 3) });
    assert.equal(lebih.status, 413);
    assert.equal(lebih.body.error.code, 'IMAGE_TOO_LARGE');
    assert.match(lebih.body.error.message, /3 MB/);
    const q = await app.api('GET', '/api/v1/me/quota', { token: u.token });
    assert.equal(q.body.terpakai, 1);
  });

  it('BVA-07b: body tepat 4 MiB masih dibaca; body > 4 MiB ditolak 413 dengan pesan batas 4 MB (sebelum batas Vercel)', async () => {
    const u = await app.register();
    // Body JSON tepat MAKS_BODY byte: lolos pembacaan body, lalu gambar (> 3 MB) ditolak oleh validasi gambar.
    const kerangka = JSON.stringify({ image_base64: '' });
    const isi = 'A'.repeat(MAKS_BODY - kerangka.length);
    const tepat = await app.api('POST', '/api/v1/descriptions', { token: u.token, body: JSON.stringify({ image_base64: isi }) });
    assert.equal(tepat.status, 413);
    assert.match(tepat.body.error.message, /melebihi batas 3 MB/);
    const lebih = await app.api('POST', '/api/v1/descriptions', { token: u.token, body: JSON.stringify({ image_base64: `${isi}AAAA` }) });
    assert.equal(lebih.status, 413);
    assert.equal(lebih.body.error.code, 'IMAGE_TOO_LARGE');
    assert.match(lebih.body.error.message, /batas 4 MB \(gambar maksimal 3 MB\)/);
    const q = await app.api('GET', '/api/v1/me/quota', { token: u.token });
    assert.equal(q.body.terpakai, 0);
  });

  it('BVA-08: SVG (teks XML) ditolak 415 IMAGE_UNSUPPORTED lewat API, kuota tidak terpakai', async () => {
    const u = await app.register();
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>').toString('base64');
    const r = await app.describe(u.token, { image_base64: svg });
    assert.equal(r.status, 415);
    assert.equal(r.body.error.code, 'IMAGE_UNSUPPORTED');
    assert.equal((await app.api('GET', '/api/v1/me/quota', { token: u.token })).body.terpakai, 0);
  });
});

describe('BVA: kecepatan suara (RF-19)', () => {
  let app;
  before(async () => {
    app = await startTestApp();
  });
  after(() => app.close());

  it('BVA-10: kecepatan 0,5 dan 2,0 diterima; 0,49 dan 2,01 ditolak 400', async () => {
    const u = await app.register();
    const put = (kecepatan_suara) => app.api('PUT', '/api/v1/settings', { token: u.token, body: { kecepatan_suara } });
    for (const ok of [0.5, 2.0]) {
      const r = await put(ok);
      assert.equal(r.status, 200, String(ok));
      assert.equal(r.body.kecepatan_suara, ok);
    }
    for (const bad of [0.49, 2.01]) {
      const r = await put(bad);
      assert.equal(r.status, 400, String(bad));
      assert.equal(r.body.error.details.field, 'kecepatan_suara');
    }
  });
});

describe('BVA: fungsi validasi gambar langsung (RF-09)', () => {
  it('BVA-09: batas ukuran berlaku pada byte hasil decode, bukan panjang teks base64', () => {
    assert.equal(decodeImagePayload(pngOfSize(MAKS_GAMBAR), { maxBytes: MAKS_GAMBAR }).buffer.length, MAKS_GAMBAR);
    assert.throws(() => decodeImagePayload(pngOfSize(MAKS_GAMBAR + 1), { maxBytes: MAKS_GAMBAR }), { code: 'IMAGE_TOO_LARGE' });
  });
});
