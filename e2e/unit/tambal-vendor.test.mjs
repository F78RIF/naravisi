// NaraVisi · e2e/unit/tambal-vendor.test.mjs
// Fungsi   : Tes scripts/tambal-vendor.mjs (TB-08, penolakan Chrome Web Store 1.2.1): alamat CDN cadangan di bundel
//            Tesseract.js & Transformers.js diganti jalur lokal; jumlah kecocokan harus persis; idempoten; berkas vendor
//            hasil `npm run vendor` tidak memuat host CDN kode; kode offscreen memakai jalur lokal chrome.runtime.getURL.
// Pemakaian: cd e2e && npm run test:unit

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CDN_TERLARANG, TAMBALAN, tambalVendor, terapkan } from '../../scripts/tambal-vendor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const VENDOR = path.join(ROOT, 'extension', 'vendor');
const adaVendor = existsSync(path.join(VENDOR, 'transformers', 'transformers.min.js'));

// Potongan ASLI dari bundel pihak ketiga (Tesseract.js 7.0.0, Transformers.js 4.3.2) sebelum ditambal.
const ASLI = {
  'tesseract/tesseract.esm.min.js': 'var c=e(330).rE,u=e(286);t.exports=i(i({},u),{},{workerPath:"https://cdn.jsdelivr.net/npm/tesseract.js@v".concat(c,"/dist/worker.min.js")});',
  'tesseract/worker.min.js': 'b=s||"https://cdn.jsdelivr.net/npm/@tesseract.js-data/".concat(i,m?"/4.0.0_best_int":"/4.0.0");' +
    'if("js"!==(c=o||"https://cdn.jsdelivr.net/npm/tesseract.js-core@v".concat(h.substring(1))).slice(-2)){}',
  'transformers/transformers.min.js': 'if(!ft.wasm.wasmPaths){let e=`https://cdn.jsdelivr.net/npm/onnxruntime-web@${ft.versions.web}/dist/`,r=".asyncify";' +
    'ft.wasm.wasmPaths={mjs:`${e}ort-wasm-simd-threaded${r}.mjs`,wasm:`${e}ort-wasm-simd-threaded${r}.wasm`}}',
};

function vendorPalsu() {
  const dir = mkdtempSync(path.join(tmpdir(), 'nv-vendor-'));
  for (const [rel, isi] of Object.entries(ASLI)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), isi);
  }
  return dir;
}

test('tambalan mengganti semua alamat CDN dengan jalur /vendor/ lokal; JS tetap valid', () => {
  const dir = vendorPalsu();
  try {
    const hasil = tambalVendor(dir);
    assert.equal(hasil.length, TAMBALAN.length);
    assert.ok(hasil.every((r) => r.status === 'ditambal'));
    const esm = readFileSync(path.join(dir, 'tesseract/tesseract.esm.min.js'), 'utf8');
    assert.match(esm, /workerPath:"\/vendor\/tesseract\/worker\.min\.js"/);
    const worker = readFileSync(path.join(dir, 'tesseract/worker.min.js'), 'utf8');
    assert.match(worker, /b=s\|\|"\/vendor\/tessdata"/);
    assert.match(worker, /c=o\|\|"\/vendor\/tesseract"/);
    const tf = readFileSync(path.join(dir, 'transformers/transformers.min.js'), 'utf8');
    assert.match(tf, /let e=`\/vendor\/transformers\/`/);
    for (const rel of Object.keys(ASLI)) {
      const isi = readFileSync(path.join(dir, rel), 'utf8');
      assert.equal(CDN_TERLARANG.test(isi), false, rel);
      assert.doesNotThrow(() => new Function(isi), rel); // eslint-disable-line no-new-func
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tambalan idempoten: dijalankan dua kali → "sudah", isi tidak berubah', () => {
  const dir = vendorPalsu();
  try {
    tambalVendor(dir);
    const sebelum = readFileSync(path.join(dir, 'tesseract/worker.min.js'), 'utf8');
    const kedua = tambalVendor(dir);
    assert.ok(kedua.every((r) => r.status === 'sudah'));
    assert.equal(readFileSync(path.join(dir, 'tesseract/worker.min.js'), 'utf8'), sebelum);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('versi pustaka berubah (pola tidak ditemukan / ganda) → GAGAL, tidak diam-diam membiarkan CDN', () => {
  const t = TAMBALAN[0];
  assert.throws(() => terapkan('kode baru tanpa pola', t), /ditemukan 0× \(harus 1×\)/);
  assert.throws(() => terapkan(`${t.cari};${t.cari}`, t), /ditemukan 2×/);
  // Pola ditambal tetapi masih ada CDN lain di berkas yang sama → tambalVendor gagal.
  const dir = vendorPalsu();
  try {
    writeFileSync(path.join(dir, 'tesseract/tesseract.esm.min.js'), `${ASLI['tesseract/tesseract.esm.min.js']}x="https://unpkg.com/lain.js";`);
    assert.throws(() => tambalVendor(dir), /masih memuat alamat CDN "unpkg\.com"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('extension/vendor hasil `npm run vendor`: tidak ada host CDN kode di berkas JS/MJS mana pun', { skip: !adaVendor && 'extension/vendor belum diisi' }, () => {
  const kotor = [];
  const jalan = (d) => {
    for (const n of readdirSync(d)) {
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) jalan(p);
      else if (/\.(m?js|json|html)$/.test(n) && CDN_TERLARANG.test(readFileSync(p, 'utf8'))) kotor.push(path.relative(VENDOR, p));
    }
  };
  jalan(VENDOR);
  assert.deepEqual(kotor, []);
});

test('kode offscreen memakai jalur lokal chrome.runtime.getURL; inti Tesseract satu varian (simd-lstm) yang ada di paket', { skip: !adaVendor && 'extension/vendor belum diisi' }, () => {
  const baca = (f) => readFileSync(path.join(ROOT, 'extension', f), 'utf8');
  const ocr = baca('offscreen/baca-teks.js');
  assert.match(ocr, /chrome\.runtime\.getURL\('vendor\/'\)/);
  assert.match(ocr, /workerPath: `\$\{VENDOR\}tesseract\/worker\.min\.js`/);
  assert.match(ocr, /corePath: `\$\{VENDOR\}tesseract\/tesseract-core-simd-lstm\.js`/); // .js → worker tidak memilih varian
  assert.match(ocr, /langPath: `\$\{VENDOR\}tessdata`/);
  assert.match(ocr, /workerBlobURL: false/);
  assert.match(ocr, /gzip: false/); // Edge Add-ons menolak berkas terkompresi di dalam paket
  for (const f of ['tesseract/worker.min.js', 'tesseract/tesseract-core-simd-lstm.js', 'tesseract/tesseract-core-simd-lstm.wasm',
    'tessdata/ind.traineddata', 'tessdata/eng.traineddata', 'transformers/ort-wasm-simd-threaded.asyncify.mjs',
    'transformers/ort-wasm-simd-threaded.asyncify.wasm', 'mediapipe/wasm/vision_wasm_internal.js', 'mediapipe/wasm/vision_wasm_internal.wasm',
    'models/efficientdet_lite0_int8.tflite']) {
    assert.ok(existsSync(path.join(VENDOR, f)), `tidak ada: vendor/${f}`);
  }
  const mo = baca('offscreen/model-offline.js');
  assert.match(mo, /chrome\.runtime\.getURL\('vendor\/transformers\/'\)/);
  assert.match(mo, /wasmPaths = \{\s*mjs: `\$\{VENDOR\}ort-wasm-simd-threaded\.asyncify\.mjs`,\s*wasm: `\$\{VENDOR\}ort-wasm-simd-threaded\.asyncify\.wasm`/);
  const mp = baca('offscreen/deteksi-objek.js');
  assert.match(mp, /chrome\.runtime\.getURL\('vendor\/mediapipe'\)/);
  assert.match(mp, /chrome\.runtime\.getURL\('vendor\/models\/efficientdet_lite0_int8\.tflite'\)/);
});
