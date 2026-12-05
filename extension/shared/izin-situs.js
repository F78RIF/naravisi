// NaraVisi · extension/shared/izin-situs.js
// Fungsi   : Izin akses gambar di semua situs ("<all_urls>"). Paket toko (paket_extension.py --toko) memindahkan izin ini
//            dari host_permissions ke optional_host_permissions, sehingga izin diminta SEKALI saat pengguna menekan
//            Setuju (dialog Chrome), bukan diberikan diam-diam saat dipasang. ZIP Releases/pengembangan: izin sudah wajib
//            di manifest → semua fungsi di sini langsung "diizinkan" tanpa dialog.
//            Tanpa izin ini panel tetap terbuka lewat activeTab, tetapi gambar dari domain lain (CDN) dan fitur otomatis
//            saat halaman dibuka (jumlah gambar, Baca berurutan, deskripsi saat fokus) tidak dapat berjalan.
// Kebutuhan: RF-09, PF-01, PF-02, kepatuhan Chrome Web Store (izin host luas → tinjauan mendalam)
// Terkait  : pages/selamat-datang.js, pages/pengaturan.js, background.js, scripts/paket_extension.py

export const IZIN_SITUS = Object.freeze({ origins: ['<all_urls>'] });

/** true bila "<all_urls>" opsional di manifest (paket toko) → perlu diminta lewat dialog Chrome. */
export function izinSitusOpsional(manifest = chrome.runtime.getManifest()) {
  return (manifest.optional_host_permissions ?? []).includes('<all_urls>');
}

/** Apakah akses gambar di semua situs sudah diberikan. */
export async function punyaIzinSitus() {
  if (!izinSitusOpsional()) return true;
  try {
    return await chrome.permissions.contains(IZIN_SITUS);
  } catch {
    return false;
  }
}

/**
 * Minta izin (dialog Chrome). HARUS dipanggil dari klik pengguna, sebelum menunggu hal lain yang lama: Chrome hanya
 * menampilkan dialog selama aktivasi pengguna masih berlaku. Bila izin sudah wajib/sudah ada → true tanpa dialog.
 * @returns {Promise<boolean>}
 */
export function mintaIzinSitus() {
  if (!izinSitusOpsional()) return Promise.resolve(true);
  return chrome.permissions.request(IZIN_SITUS).catch(() => false);
}

export const TEKS_IZIN_DITOLAK =
  'Akses gambar di semua situs tidak diizinkan. Panel tetap bisa dibuka, tetapi gambar dari situs lain dan fitur otomatis tidak berjalan. Izin bisa diberikan nanti di Pengaturan, bagian Data dan privasi.';
