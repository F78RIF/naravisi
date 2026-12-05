// NaraVisi · e2e/unit/kompres-gambar.test.mjs
// Fungsi   : Tes unit shared/kompres-gambar.js & batas MAX_IMAGE_BYTES: gambar dikecilkan sampai muat batas server Vercel
//            (body JSON ≤ 4 MB, gambar ≤ 3 MB) — mutu turun dulu, lalu ukuran; tidak pernah di bawah 320 px.
// Kebutuhan: RF-09, deploy Vercel
// Pemakaian: cd e2e && npm run test:unit

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_IMAGE_BYTES } from '../../extension/shared/config.js';
import { kompresKeBatas, MUTU, SISI_MIN, ukuranAwal } from '../../extension/shared/kompres-gambar.js';

// Encoder tiruan: ukuran JPEG sebanding piksel × mutu (cukup untuk menguji urutan langkah).
function encoderTiruan(bytePerPikselPadaMutu1) {
  const panggilan = [];
  const encode = async (w, h, q) => {
    panggilan.push([w, h, q]);
    return { size: Math.round(w * h * bytePerPikselPadaMutu1 * q), w, h, q };
  };
  return { encode, panggilan };
}

test('ukuranAwal: sisi terpanjang 1280 px, rasio tetap, gambar kecil tidak diperbesar', () => {
  assert.deepEqual(ukuranAwal(4000, 3000), { lebar: 1280, tinggi: 960 });
  assert.deepEqual(ukuranAwal(600, 2400), { lebar: 320, tinggi: 1280 });
  assert.deepEqual(ukuranAwal(200, 100), { lebar: 200, tinggi: 100 });
});

test('gambar yang sudah muat: satu kali encode mutu 0,9', async () => {
  const { encode, panggilan } = encoderTiruan(0.5);
  const hasil = await kompresKeBatas({ lebar: 4000, tinggi: 3000, maksByte: MAX_IMAGE_BYTES, encode });
  assert.deepEqual(panggilan, [[1280, 960, 0.9]]);
  assert.ok(hasil.size <= MAX_IMAGE_BYTES);
});

test('terlalu besar: mutu turun 0,9 → 0,6 dulu, lalu ukuran 75 % per langkah sampai muat', async () => {
  const { encode, panggilan } = encoderTiruan(3); // 1280×960×3: mutu 0,9 ≈ 3,3 MB, 0,8 ≈ 2,9 MB, 0,7 ≈ 2,6 MB
  const hasil = await kompresKeBatas({ lebar: 1280, tinggi: 960, maksByte: MAX_IMAGE_BYTES, encode });
  assert.deepEqual(panggilan, [[1280, 960, 0.9], [1280, 960, 0.8], [1280, 960, 0.7]]);
  assert.ok(hasil.size <= MAX_IMAGE_BYTES);
  const { encode: e2, panggilan: p2 } = encoderTiruan(10); // butuh pengecilan ukuran
  const h2 = await kompresKeBatas({ lebar: 1280, tinggi: 960, maksByte: MAX_IMAGE_BYTES, encode: e2 });
  assert.ok(h2.size <= MAX_IMAGE_BYTES);
  assert.deepEqual(p2.slice(0, 5).map((p) => [p[0], p[2]]), [[1280, 0.9], [1280, 0.8], [1280, 0.7], [1280, 0.6], [960, 0.9]]);
  assert.ok(h2.w < 1280);
  assert.ok(p2.every(([w, h]) => Math.max(w, h) >= SISI_MIN));
});

test('tidak bisa muat sampai 320 px → hasil terkecil dikembalikan (pemanggil menolak IMAGE_TOO_LARGE)', async () => {
  const { encode, panggilan } = encoderTiruan(1e6);
  const hasil = await kompresKeBatas({ lebar: 1280, tinggi: 1280, maksByte: MAX_IMAGE_BYTES, encode });
  assert.ok(hasil.size > MAX_IMAGE_BYTES);
  assert.equal(Math.min(...panggilan.map((p) => p[0])), hasil.w);
  assert.ok(hasil.w >= SISI_MIN);
});

test('ukuran JPEG tidak selalu mengecil saat mutu turun → tetap mengembalikan hasil TERKECIL (yang pertama bila sama)', async () => {
  // JPEG nyata kadang membesar pada mutu lebih rendah (derau). Urutan ukuran per langkah: 0,9 / 0,8 / 0,7 / 0,6.
  const ukuran = new Map([[0.9, 5_000_000], [0.8, 4_000_000], [0.7, 4_500_000], [0.6, 6_000_000]]);
  const panggilan = [];
  const encode = async (w, h, q) => {
    panggilan.push([w, h, q]);
    return { size: ukuran.get(q), w, h, q };
  };
  const hasil = await kompresKeBatas({ lebar: 1280, tinggi: 960, maksByte: MAX_IMAGE_BYTES, encode });
  assert.deepEqual([hasil.w, hasil.q, hasil.size], [1280, 0.8, 4_000_000]);
  assert.equal(panggilan.length % MUTU.length, 0);
  assert.ok(panggilan.length > MUTU.length, 'ukuran juga diperkecil sebelum menyerah');
  assert.ok(panggilan.every(([w, h]) => Math.max(w, h) >= SISI_MIN));
});

test('MAX_IMAGE_BYTES: base64 + JSON < 4 MiB (batas server) dan gambar ≤ 3 MB (batas gambar server)', () => {
  const base64 = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;
  const konteks = 4 * 1024; // page_url, alt, judul halaman (dipotong ekstensi), lang
  assert.ok(base64 + konteks < 4 * 1024 * 1024, `body ±${base64 + konteks} byte`);
  assert.ok(MAX_IMAGE_BYTES <= 3_000_000);
});
