// NaraVisi · extension/offscreen/deteksi-objek.js
// Fungsi   : Deteksi objek lokal dengan MediaPipe Tasks Vision (ObjectDetector, EfficientDet-Lite0 int8).
//            Berjalan di dokumen offscreen (bukan di halaman web). Semua berkas (.mjs, .wasm, .tflite) ada di
//            extension/vendor/, tidak ada yang diunduh dari internet: gratis, offline, tidak memakai kuota.
//            Gambar kecil 64×64 yang sama dipakai untuk penyaring gambar polos (PF-05) dan warna dominan (PF-08).
// Kebutuhan: PF-05, PF-08, PF-09
// Terkait  : offscreen.js (penerima pesan), shared/deteksi.js, shared/label-id.json, shared/label-coco.json, shared/model-label.js, shared/warna.js,
//            shared/warna-id.json, background.js (detectObjects)

import { AMBANG_POLOS, gabungkanObjek, kalimatObjek, SKOR_MIN, variansiWarna } from '../shared/deteksi.js';
import { modelDenganLabel } from '../shared/model-label.js';
import { warnaDominan } from '../shared/warna.js';
import { orientasi } from '../shared/orientasi.js';

// chrome-extension://<id>/vendor/... — bundel, wasm & model dari paket extension, tidak ada yang dari CDN (TB-08).
const VENDOR = chrome.runtime.getURL('vendor/mediapipe');
const MODEL_URL = chrome.runtime.getURL('vendor/models/efficientdet_lite0_int8.tflite');
const MAKS_HASIL = 20; // kotak terbanyak yang diminta dari model per gambar
const SISI_POLOS = 64; // gambar diperkecil ke 64×64 px sebelum keragaman warnanya diukur

let siap = null; // Promise<{ detector, kamus }> — dibuat sekali, dipakai ulang
let kamusWarna = null; // Promise isi shared/warna-id.json (PF-08)

// [PF-05] Deteksi objek lokal — memuat model sekali (lazy) saat pertama dibutuhkan, lalu dipakai ulang
function muatDetektor() {
  siap ??= (async () => {
    const t0 = performance.now();
    // Diimpor dinamis: ~10 MB wasm baru dibaca saat deteksi pertama, bukan saat dokumen offscreen dibuat.
    const { ObjectDetector } = await import(`${VENDOR}/vision_bundle.mjs`);
    // Fileset ditulis langsung = hasil FilesetResolver.forVisionTasks(chrome.runtime.getURL('vendor/mediapipe/wasm'))
    // pada browser ber-SIMD, tanpa perlu menyertakan varian nosimd (Chrome ≥ 91 mendukung SIMD; manifest ≥ 116).
    const fileset = {
      wasmLoaderPath: `${VENDOR}/wasm/vision_wasm_internal.js`,
      wasmBinaryPath: `${VENDOR}/wasm/vision_wasm_internal.wasm`,
    };
    // .tflite di paket tanpa ZIP labels.txt (Edge Add-ons menolak berkas terkompresi); ZIP itu disusun ulang di memori
    // dari label-coco.json → model identik dengan aslinya, diberikan sebagai buffer.
    const [model, labelModel, kamus] = await Promise.all([
      fetch(MODEL_URL).then((r) => r.arrayBuffer()),
      fetch(new URL('../shared/label-coco.json', import.meta.url)).then((r) => r.json()),
      fetch(new URL('../shared/label-id.json', import.meta.url)).then((r) => r.json()),
    ]);
    const detector = await ObjectDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: modelDenganLabel(new Uint8Array(model), labelModel), delegate: 'CPU' },
      runningMode: 'IMAGE',
      scoreThreshold: SKOR_MIN,
      maxResults: MAKS_HASIL,
    });
    return { detector, kamus, muatMs: Math.round(performance.now() - t0) };
  })().catch((err) => {
    siap = null; // gagal memuat → coba lagi pada permintaan berikutnya
    throw err;
  });
  return siap;
}

// [PF-05] Deteksi objek lokal — piksel gambar kecil 64×64 (untuk penyaring gambar hampir polos)
// [PF-08] Warna dominan — piksel yang sama dipakai untuk kuantisasi warna (tidak menggambar ulang)
function pikselKecil(bitmap) {
  const canvas = new OffscreenCanvas(SISI_POLOS, SISI_POLOS);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, SISI_POLOS, SISI_POLOS);
  return ctx.getImageData(0, 0, SISI_POLOS, SISI_POLOS).data;
}

// [PF-08] Warna dominan — maks. 2 warna dengan porsi ≥ 15% dari gambar 64×64 (gagal → tanpa warna)
async function ukurWarna(rgba) {
  kamusWarna ??= fetch(new URL('../shared/warna-id.json', import.meta.url)).then((r) => r.json());
  try {
    const t0 = performance.now();
    const warna = warnaDominan(rgba, await kamusWarna);
    return { warna, warnaMs: Math.round((performance.now() - t0) * 10) / 10 };
  } catch {
    kamusWarna = null;
    return { warna: [], warnaMs: 0 };
  }
}

// [PF-05] Deteksi objek lokal — mendeteksi objek pada gambar yang sudah dinormalisasi service worker
/**
 * @param {string} dataUrl  gambar (JPEG/PNG/WebP/GIF) dari service worker, sudah ≤ 1280 px
 * @returns {Promise<{objek: Array<{nama, jumlah, skor}>, kalimat: string, polos: boolean, variansi: number,
 *   warna: Array<{nama, porsi}>, warnaMs: number, ms: number, muatMs: number}>}
 */
export async function deteksiObjek(dataUrl) {
  const { detector, kamus, muatMs } = await muatDetektor();
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  try {
    const t0 = performance.now();
    const hasil = detector.detect(bitmap);
    const ms = Math.round(performance.now() - t0);
    const mentah = (hasil.detections ?? []).map((d) => ({
      label: d.categories?.[0]?.categoryName ?? '',
      score: d.categories?.[0]?.score ?? 0,
    }));
    const objek = gabungkanObjek(mentah, kamus);
    const rgba = pikselKecil(bitmap);
    const variansi = Math.round(variansiWarna(rgba) * 10) / 10;
    const { warna, warnaMs } = await ukurWarna(rgba);
    // [PF-09] Orientasi — rasio dari gambar yang sama (normalisasi ≤ 1280 px tidak mengubah rasio)
    const o = orientasi(bitmap.width, bitmap.height);
    return { objek, kalimat: kalimatObjek(objek), polos: variansi < AMBANG_POLOS, variansi, warna, warnaMs, lebar: bitmap.width, tinggi: bitmap.height, orientasi: o, ms, muatMs };
  } finally {
    bitmap.close();
  }
}
