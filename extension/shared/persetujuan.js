// NaraVisi · extension/shared/persetujuan.js
// Fungsi   : Persetujuan pengiriman data (kebijakan Chrome Web Store "prominent disclosure"): sebelum gambar pertama
//            dikirim, pengguna diberi tahu bahwa gambar yang ia pilih dikirim ke server NaraVisi lalu ke Google Gemini
//            (atau penyedia cadangan) untuk dideskripsikan, dan harus memilih sendiri. Tanpa persetujuan hanya fitur
//            di perangkat yang berjalan (deteksi benda, tulisan/OCR, kode QR, warna, AI di perangkat); tidak ada gambar
//            yang keluar dari komputer. Disimpan di chrome.storage.local (hanya di perangkat ini).
// Kebutuhan: RNF-13 (privasi), kebijakan Chrome Web Store (User Data Policy)
// Terkait  : background.js (requestDescription, handleScanCommand), pages/selamat-datang.*, pages/pengaturan.*,
//            site/privasi.html, docs/CHROME_WEB_STORE.md

export const KUNCI_PERSETUJUAN = 'nvPersetujuan';
export const VERSI_PERSETUJUAN = 1; // naikkan bila isi pemberitahuan berubah berarti → pengguna ditanya ulang

export const TEKS_PERSETUJUAN = Object.freeze({
  judul: 'Sebelum mulai: gambar dan data Anda',
  poin: [
    'Saat Anda memilih gambar untuk dideskripsikan, gambar itu dikirim ke server NaraVisi, lalu ke Google Gemini (atau penyedia AI cadangan) untuk dibuatkan deskripsinya.',
    'Server menyimpan nama, email, dan riwayat deskripsi akun Anda (teks deskripsi, alamat halaman, dan alamat gambar). File gambarnya tidak disimpan.',
    'Riwayat dapat Anda hapus di halaman Riwayat, dan akun beserta seluruh datanya di halaman Profil, kapan saja.',
    'Bila tidak setuju, NaraVisi tetap bisa mengenali benda, tulisan, kode QR, dan warna langsung di perangkat Anda. Tidak ada gambar yang dikirim.',
  ],
});

/** Kalimat yang dibacakan pemandu suara saat pemberitahuan tampil. */
export function teksDibacakan() {
  return `${TEKS_PERSETUJUAN.judul}. ${TEKS_PERSETUJUAN.poin.join(' ')} Tekan Tab untuk memilih Setuju, atau Hanya fitur di perangkat.`;
}

/** @returns {Promise<{status: 'setuju'|'tolak', versi: number, waktu: string} | null>} null = belum memilih / versi lama */
export async function bacaPersetujuan() {
  const nilai = (await chrome.storage.local.get(KUNCI_PERSETUJUAN))[KUNCI_PERSETUJUAN];
  if (!nilai || nilai.versi !== VERSI_PERSETUJUAN || !['setuju', 'tolak'].includes(nilai.status)) return null;
  return nilai;
}

/** true hanya bila pengguna memilih Setuju untuk versi pemberitahuan yang berlaku. */
export async function bolehKirimKeServer() {
  return (await bacaPersetujuan())?.status === 'setuju';
}

export async function simpanPersetujuan(setuju) {
  const nilai = { status: setuju ? 'setuju' : 'tolak', versi: VERSI_PERSETUJUAN, waktu: new Date().toISOString() };
  await chrome.storage.local.set({ [KUNCI_PERSETUJUAN]: nilai });
  return nilai;
}
