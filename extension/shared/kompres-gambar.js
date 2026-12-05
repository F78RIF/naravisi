// NaraVisi · extension/shared/kompres-gambar.js
// Fungsi   : Mengecilkan gambar sampai muat batas server (Vercel: body permintaan ≤ 4 MB, gambar ≤ 3 MB): JPEG dengan
//            mutu bertahap 0,9 → 0,6, lalu ukuran diperkecil 75 % per langkah, sisi terpanjang tidak di bawah 320 px.
//            Fungsi murni: `encode(lebar, tinggi, mutu)` disediakan pemanggil (OffscreenCanvas di background.js,
//            tiruan di tes unit), jadi aturan ini bisa diuji tanpa browser.
// Kebutuhan: RF-09, deploy Vercel (batas body 4,5 MB)
// Terkait  : background.js (normalizeBlob), shared/config.js (MAX_IMAGE_BYTES), backend/src/config.js (MAX_BODY_BYTES)

export const SISI_MAKS = 1280; // sisi terpanjang gambar yang dikirim ke AI
export const SISI_MIN = 320; // di bawah ini gambar tidak diperkecil lagi (detail hilang)
export const MUTU = Object.freeze([0.9, 0.8, 0.7, 0.6]);
const LANGKAH_SKALA = 0.75;

/** Ukuran awal: sisi terpanjang ≤ SISI_MAKS, rasio tetap, minimal 1 px. */
export function ukuranAwal(lebar, tinggi, sisiMaks = SISI_MAKS) {
  const skala = Math.min(1, sisiMaks / Math.max(lebar, tinggi));
  return { lebar: Math.max(1, Math.round(lebar * skala)), tinggi: Math.max(1, Math.round(tinggi * skala)) };
}

/**
 * @param {{ lebar: number, tinggi: number, maksByte: number, encode: (w: number, h: number, q: number) => Promise<Blob> }} p
 * @returns {Promise<Blob>} JPEG pertama yang ≤ maksByte; bila tidak tercapai, hasil terkecil (pemanggil menolaknya).
 */
export async function kompresKeBatas({ lebar, tinggi, maksByte, encode }) {
  let { lebar: w, tinggi: h } = ukuranAwal(lebar, tinggi);
  let terkecil = null;
  for (;;) {
    for (const q of MUTU) {
      const hasil = await encode(w, h, q);
      if (hasil.size <= maksByte) return hasil;
      if (!terkecil || hasil.size < terkecil.size) terkecil = hasil;
    }
    if (Math.max(w, h) * LANGKAH_SKALA < SISI_MIN) return terkecil;
    w = Math.max(1, Math.round(w * LANGKAH_SKALA));
    h = Math.max(1, Math.round(h * LANGKAH_SKALA));
  }
}
