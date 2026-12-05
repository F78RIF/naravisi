// NaraVisi · scripts/tambal-vendor.mjs
// Fungsi   : Menambal (patch) pustaka pihak ketiga di extension/vendor SETELAH disalin dari e2e/node_modules, supaya
//            paket extension tidak memuat satu pun alamat CDN untuk KODE (JS/WASM). Chrome Web Store menolak NaraVisi
//            1.2.1 (5 Des 2026): "Menyertakan kode yang dihosting dari jarak jauh dalam item Manifes V3". Pemicunya
//            alamat cadangan cdn.jsdelivr.net di dalam bundel Tesseract.js dan Transformers.js (ONNX Runtime). NaraVisi
//            sudah selalu memberi jalur lokal (workerPath/corePath/langPath, wasmPaths), tetapi string CDN cadangan itu
//            tetap ada di berkas dan ditandai pemindai statis toko.
//            Setiap tambalan mengganti alamat CDN dengan jalur di dalam extension (/vendor/...). Jumlah kecocokan harus
//            PERSIS seperti yang diharapkan; bila pustaka diperbarui dan kodenya berubah, skrip GAGAL (tidak diam-diam
//            membiarkan alamat CDN). Idempoten: berkas yang sudah ditambal dikenali dan dilewati.
// Kebutuhan: PF-05, PF-06, PF-10 (lapis lokal tanpa kode jarak jauh), kepatuhan Chrome Web Store (TB-08)
// Terkait  : scripts/salin-vendor.mjs (memanggil skrip ini), scripts/salin-lapis-lokal.mjs,
//            scripts/audit-remote-code.mjs, e2e/unit/tambal-vendor.test.mjs, docs/testing/LAMPIRAN/audit-remote-code-1.2.2.md
// Pemakaian: node scripts/tambal-vendor.mjs [folder-vendor]      (bawaan: extension/vendor)

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Daftar tambalan. `cari` = string atau RegExp (global); `jumlah` = banyaknya kecocokan yang WAJIB ada sebelum ditambal.
 * `ganti` = jalur di dalam extension (diawali "/", jadi selalu chrome-extension://<id>/vendor/...). Jalur ini hanya
 * cadangan: kode NaraVisi tetap memberi jalur lengkap sendiri (offscreen/baca-teks.js, offscreen/model-offline.js).
 */
export const TAMBALAN = [
  {
    berkas: 'tesseract/tesseract.esm.min.js',
    alasan: 'workerPath bawaan Tesseract.js menunjuk worker.min.js di jsDelivr → worker lokal',
    cari: '"https://cdn.jsdelivr.net/npm/tesseract.js@v".concat(c,"/dist/worker.min.js")',
    ganti: '"/vendor/tesseract/worker.min.js"',
    jumlah: 1,
  },
  {
    berkas: 'tesseract/worker.min.js',
    alasan: 'corePath bawaan menunjuk tesseract.js-core (JS+WASM) di jsDelivr → folder inti lokal',
    cari: '"https://cdn.jsdelivr.net/npm/tesseract.js-core@v".concat(h.substring(1))',
    ganti: '"/vendor/tesseract"',
    jumlah: 1,
  },
  {
    berkas: 'tesseract/worker.min.js',
    alasan: 'langPath bawaan menunjuk data bahasa di jsDelivr → tessdata lokal (data, tetapi tetap dilokalkan)',
    cari: '"https://cdn.jsdelivr.net/npm/@tesseract.js-data/".concat(i,m?"/4.0.0_best_int":"/4.0.0")',
    ganti: '"/vendor/tessdata"',
    jumlah: 1,
  },
  {
    berkas: 'transformers/transformers.min.js',
    alasan: 'wasmPaths bawaan ONNX Runtime menunjuk ort-wasm*.mjs/.wasm di jsDelivr → vendor/transformers lokal',
    cari: /https:\/\/cdn\.jsdelivr\.net\/npm\/onnxruntime-web@\$\{[^}`]{1,80}\}\/dist\//g,
    ganti: '/vendor/transformers/',
    jumlah: 1,
  },
];

/** Host CDN kode yang tidak boleh tersisa di berkas vendor mana pun setelah ditambal. */
export const CDN_TERLARANG = /cdn\.jsdelivr\.net|fastly\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|cdn\.skypack\.dev|ga\.jspm\.io|raw\.githubusercontent\.com/i;

function hitung(teks, cari) {
  if (typeof cari === 'string') return teks.split(cari).length - 1;
  return (teks.match(new RegExp(cari.source, cari.flags.includes('g') ? cari.flags : `${cari.flags}g`)) || []).length;
}

/** Terapkan satu tambalan pada teks. Mengembalikan { teks, status: 'ditambal'|'sudah' } atau melempar galat. */
export function terapkan(teks, t) {
  const n = hitung(teks, t.cari);
  if (n === t.jumlah) {
    const hasil = typeof t.cari === 'string' ? teks.split(t.cari).join(t.ganti) : teks.replace(t.cari, () => t.ganti);
    return { teks: hasil, status: 'ditambal' };
  }
  if (n === 0 && teks.includes(t.ganti)) return { teks, status: 'sudah' };
  throw new Error(`${t.berkas}: pola ditemukan ${n}× (harus ${t.jumlah}×). Versi pustaka berubah? ` +
    `Periksa ulang tambalan "${t.alasan}" di scripts/tambal-vendor.mjs.`);
}

/** Tambal semua berkas di `vendorDir`. Mengembalikan ringkasan per tambalan. Galat bila ada CDN kode tersisa. */
export function tambalVendor(vendorDir = path.join(ROOT, 'extension/vendor')) {
  const ringkasan = [];
  const isi = new Map();
  for (const t of TAMBALAN) {
    const p = path.join(vendorDir, t.berkas);
    if (!existsSync(p)) throw new Error(`Berkas vendor tidak ada: ${t.berkas}. Jalankan dulu: npm run vendor`);
    const { teks, status } = terapkan(isi.get(p) ?? readFileSync(p, 'utf8'), t);
    isi.set(p, teks);
    ringkasan.push({ berkas: t.berkas, alasan: t.alasan, status });
  }
  for (const [p, teks] of isi) {
    const sisa = teks.match(CDN_TERLARANG);
    if (sisa) throw new Error(`${path.relative(vendorDir, p)} masih memuat alamat CDN "${sisa[0]}" setelah ditambal.`);
    if (readFileSync(p, 'utf8') !== teks) writeFileSync(p, teks);
  }
  return ringkasan;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const hasil = tambalVendor(process.argv[2] ? path.resolve(process.argv[2]) : undefined);
    for (const r of hasil) console.log(`  ${r.status === 'ditambal' ? 'ditambal' : 'sudah   '}  ${r.berkas} — ${r.alasan}`);
    console.log('Tambalan vendor: tidak ada alamat CDN kode tersisa.');
  } catch (err) {
    console.error(`GAGAL menambal vendor: ${err.message}`);
    process.exit(1);
  }
}
