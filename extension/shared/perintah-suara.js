// NaraVisi · extension/shared/perintah-suara.js
// Fungsi   : Utilitas bersama untuk perintah suara PF-12: pencocokan kata kunci "deteksi" dan konstanta jeda TTS.
// Kebutuhan: PF-12
// Terkait  : offscreen/perintah-suara.js, offscreen/whisper.js, background.js

export const KATA_KUNCI_DETEKSI = 'deteksi';
export const JEDA_SETELAH_TTS_MS = 450;
export const COOLDOWN_PICU_MS = 2000;

/**
 * Normalisasi transkrip suara dan periksa apakah mengandung kata kunci "deteksi".
 * Mengabaikan token non-ucapan Whisper seperti `[BLANK_AUDIO]`, `[MUSIC]`, atau `(hening)`.
 */
export function cocokPerintahDeteksi(teks) {
  if (typeof teks !== 'string') return false;
  const bersih = teks
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!bersih) return false;
  return /\bdeteksi\b/.test(bersih);
}
