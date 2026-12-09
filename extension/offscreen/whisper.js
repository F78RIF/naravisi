// NaraVisi · extension/offscreen/whisper.js
// Fungsi   : Pengenalan ucapan offline menggunakan Whisper tiny (Transformers.js) untuk perintah suara PF-12.
//            Berjalan di dokumen offscreen, WebGPU bila ada, WASM bila tidak, dengan batas waktu.
//            Bobot hanya diunduh setelah pengguna menyetujui (unduhWhisper dengan izin).
// Kebutuhan: PF-12
// Terkait  : offscreen/model-offline.js, offscreen/perintah-suara.js, offscreen.js, background.js

import { denganIzin, PAKET, pelacakProgres, pilihPerangkat } from './model-offline.js';

export const BATAS_WHISPER_MS = 15000;
const [WHISPER] = PAKET.whisper.model;

let siap = null; // Promise<{ asr, perangkat, muatMs }>

function muat({ izinUnduh = false, progres } = {}) {
  if (siap && !izinUnduh) return siap;
  siap = denganIzin(izinUnduh, async (T) => {
    const t0 = performance.now();
    const perangkat = await pilihPerangkat();
    const asr = await T.pipeline('automatic-speech-recognition', WHISPER.id, {
      revision: WHISPER.revisi,
      dtype: WHISPER.dtype,
      device: perangkat,
      progress_callback: progres,
    });
    return { asr, perangkat, muatMs: Math.round(performance.now() - t0) };
  }).catch((err) => {
    siap = null;
    throw err;
  });
  return siap;
}

// [PF-12] Perintah suara — unduh bobot Whisper tiny (hanya dipanggil setelah konfirmasi pengguna yang dibacakan)
export async function unduhWhisper(lapor) {
  const m = await muat({ izinUnduh: true, progres: pelacakProgres('whisper', lapor) });
  return { perangkat: m.perangkat, muatMs: m.muatMs };
}

/**
 * Transkrip potongan audio 16 kHz mono (Float32Array) ke teks bahasa Indonesia.
 * @param {Float32Array} pcm16k
 * @returns {Promise<{teks: string, perangkat: string, ms: number}>}
 */
export async function transkripWhisper(pcm16k, { batasMs = BATAS_WHISPER_MS } = {}) {
  if (!(pcm16k instanceof Float32Array) || pcm16k.length === 0) return { teks: '', perangkat: 'wasm', ms: 0 };
  let timer;
  const habis = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('WHISPER_TIMEOUT')), batasMs);
  });
  try {
    return await Promise.race([
      habis,
      (async () => {
        const m = await muat();
        const t0 = performance.now();
        const hasil = await m.asr(pcm16k, { language: 'indonesian', task: 'transcribe' });
        const teks = String(hasil?.text ?? '').trim();
        return { teks, perangkat: m.perangkat, ms: Math.round(performance.now() - t0) };
      })(),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Lepaskan model Whisper dari memori (dipakai saat model dihapus). */
export async function lepasWhisper() {
  const lama = siap;
  siap = null;
  try {
    const m = await lama;
    await m?.asr?.dispose?.();
  } catch {
    /* belum dimuat */
  }
}
