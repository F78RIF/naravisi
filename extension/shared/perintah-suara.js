// NaraVisi · extension/shared/perintah-suara.js
// Fungsi   : Utilitas bersama untuk perintah suara PF-12: pengurai perintah ("deteksi"),
//            penyimpanan status di chrome.storage.local, dan permintaan izin mikrofon permanen.
// Kebutuhan: PF-12
// Terkait  : offscreen/perintah-suara.js, offscreen/whisper.js, background.js, pages/pengaturan.js, pages/selamat-datang.js, popup/popup.js

export const KATA_KUNCI_DETEKSI = 'deteksi';
export const JEDA_SETELAH_TTS_MS = 450;
export const COOLDOWN_PICU_MS = 2000;
export const PERINTAH_SUARA_KEY = 'nvPerintahSuara';

export const TEKS_SUARA_AKTIF = 'Perintah suara aktif. Ucapkan deteksi kapan saja untuk memindai gambar di halaman.';
export const TEKS_SUARA_MATI = 'Perintah suara dimatikan.';

function bersihkanTranskrip(teks) {
  if (typeof teks !== 'string') return '';
  return teks
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Urai transkrip suara menjadi aksi `{ aksi: 'deteksi' }` atau `null` bila tidak cocok.
 */
export function uraiPerintahSuara(teks) {
  const bersih = bersihkanTranskrip(teks);
  if (!bersih) return null;

  const tanpaTanda = bersih.replace(/[^\p{L}\p{N}\s.]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!tanpaTanda) return null;

  if (/\bdeteksi\b/.test(tanpaTanda)) return { aksi: 'deteksi' };
  return null;
}

/** Periksa apakah transkrip mengandung kata kunci "deteksi". */
export function cocokPerintahDeteksi(teks) {
  return uraiPerintahSuara(teks)?.aksi === 'deteksi';
}

/** Baca status aktif perintah suara dari chrome.storage.local. */
export async function getPerintahSuara() {
  const data = await chrome.storage.local.get(PERINTAH_SUARA_KEY);
  return Boolean(data?.[PERINTAH_SUARA_KEY]);
}

/** Simpan status aktif perintah suara ke chrome.storage.local. */
export async function setPerintahSuara(aktif) {
  await chrome.storage.local.set({ [PERINTAH_SUARA_KEY]: Boolean(aktif) });
}

/** Minta izin mikrofon di halaman internal ekstensi agar tersimpan permanen di level ekstensi Chrome. */
export async function mintaIzinMikrofon() {
  if (!navigator.mediaDevices?.getUserMedia) {
    return { ok: false, alasan: 'tanpa_mikrofon', pesan: 'Mikrofon tidak didukung pada perangkat ini.' };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) track.stop();
    return { ok: true };
  } catch (err) {
    const nama = err?.name || '';
    if (nama === 'NotFoundError' || nama === 'DevicesNotFoundError') {
      return { ok: false, alasan: 'tanpa_mikrofon', pesan: 'Mikrofon tidak ditemukan pada perangkat ini.' };
    }
    return {
      ok: false,
      alasan: 'izin_ditolak',
      pesan: 'Izin mikrofon ditolak. Izinkan mikrofon di pengaturan browser untuk memakai perintah suara.',
    };
  }
}

/** Minta izin mikrofon lalu aktifkan perintah suara di chrome.storage.local. */
export async function aktifkanPerintahSuara() {
  const izin = await mintaIzinMikrofon();
  if (!izin.ok) return izin;
  await setPerintahSuara(true);
  return { ok: true, pesan: TEKS_SUARA_AKTIF };
}
