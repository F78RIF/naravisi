// NaraVisi · extension/shared/perintah-suara.js
// Fungsi   : Utilitas bersama untuk perintah suara PF-12: pengurai perintah ("deteksi", "buka", "cari", "kembali"),
//            penyimpanan status di chrome.storage.local, dan permintaan izin mikrofon permanen.
// Kebutuhan: PF-12
// Terkait  : offscreen/perintah-suara.js, offscreen/whisper.js, background.js, pages/beranda.js, pages/pengaturan.js, pages/selamat-datang.js, popup/popup.js

export const KATA_KUNCI_DETEKSI = 'deteksi';
export const JEDA_SETELAH_TTS_MS = 450;
export const COOLDOWN_PICU_MS = 2000;
export const PERINTAH_SUARA_KEY = 'nvPerintahSuara';

export const TEKS_SUARA_AKTIF = 'Perintah suara aktif. Ucapkan deteksi kapan saja untuk memindai gambar di halaman.';
export const TEKS_SUARA_MATI = 'Perintah suara dimatikan.';
export const TEKS_BERANDA_SAMBUTAN =
  'Beranda NaraVisi. Ucapkan buka diikuti nama situs, cari diikuti topik, atau deteksi untuk memindai gambar.';

const SITUS_POPULER = Object.freeze({
  youtube: { url: 'https://www.youtube.com', label: 'YouTube' },
  wikipedia: { url: 'https://id.wikipedia.org', label: 'Wikipedia' },
  gmail: { url: 'https://mail.google.com', label: 'Gmail' },
  google: { url: 'https://www.google.com', label: 'Google' },
  detik: { url: 'https://www.detik.com', label: 'Detik' },
  kompas: { url: 'https://www.kompas.com', label: 'Kompas' },
  'cnn indonesia': { url: 'https://www.cnnindonesia.com', label: 'CNN Indonesia' },
  cnn: { url: 'https://www.cnnindonesia.com', label: 'CNN Indonesia' },
  github: { url: 'https://github.com', label: 'GitHub' },
  whatsapp: { url: 'https://web.whatsapp.com', label: 'WhatsApp' },
  instagram: { url: 'https://www.instagram.com', label: 'Instagram' },
  facebook: { url: 'https://www.facebook.com', label: 'Facebook' },
  shopee: { url: 'https://www.shopee.co.id', label: 'Shopee' },
  tokopedia: { url: 'https://www.tokopedia.com', label: 'Tokopedia' },
});

const DOMAIN_RE = /^(?:https?:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?)$/i;

function bersihkanTranskrip(teks) {
  if (typeof teks !== 'string') return '';
  return teks
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Ubah tujuan ucapan ("youtube", "kompas.com", "wikipedia titik org") menjadi URL https:// dan label bacaan.
 */
export function selesaikanUrlTujuan(tujuanMentah) {
  const rapi = String(tujuanMentah || '')
    .trim()
    .replace(/[.!?,;:]+$/g, '')
    .replace(/\s+(?:titik|dot)\s+/gi, '.')
    .replace(/\s+/g, ' ');
  if (!rapi) return null;

  const populer = SITUS_POPULER[rapi.toLowerCase()];
  if (populer) return populer;

  const tanpaSpasi = rapi.replace(/\s+/g, '');
  const m = tanpaSpasi.match(DOMAIN_RE);
  if (m) {
    const url = /^https?:\/\//i.test(tanpaSpasi) ? tanpaSpasi : `https://${m[1]}`;
    return { url, label: m[1].split('/')[0] };
  }

  return {
    url: `https://www.google.com/search?q=${encodeURIComponent(rapi)}`,
    label: rapi,
  };
}

/**
 * Urai transkrip suara menjadi salah satu aksi:
 * - `{ aksi: 'deteksi' }`
 * - `{ aksi: 'kembali' }`
 * - `{ aksi: 'buka', tujuan, url, label }`
 * - `{ aksi: 'cari', kueri, url }`
 * - `null` bila tidak cocok
 */
export function uraiPerintahSuara(teks) {
  const bersih = bersihkanTranskrip(teks);
  if (!bersih) return null;

  const tanpaTanda = bersih.replace(/[^\p{L}\p{N}\s.]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!tanpaTanda) return null;

  if (/\bdeteksi\b/.test(tanpaTanda)) return { aksi: 'deteksi' };
  if (/\bkembali\b/.test(tanpaTanda)) return { aksi: 'kembali' };

  const matchBuka = tanpaTanda.match(/(?:^|\s)buka\s+(.+)$/);
  if (matchBuka) {
    const tujuan = matchBuka[1].trim();
    const hasil = selesaikanUrlTujuan(tujuan);
    if (hasil) return { aksi: 'buka', tujuan, url: hasil.url, label: hasil.label };
  }

  const matchCari = tanpaTanda.match(/(?:^|\s)cari\s+(.+)$/);
  if (matchCari) {
    const kueri = matchCari[1].replace(/[.!?,;:]+$/g, '').trim();
    if (kueri) {
      return {
        aksi: 'cari',
        kueri,
        url: `https://www.google.com/search?q=${encodeURIComponent(kueri)}`,
      };
    }
  }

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
