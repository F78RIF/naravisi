// NaraVisi · backend/src/lib/descriptionCache.js
// Fungsi   : Cache deskripsi di memori berdasarkan hash SHA-256 byte gambar + bahasa (LRU, umur terbatas), agar gambar
//            yang sama tidak memakai kuota Gemini/OpenRouter lagi. Yang disimpan hanya hash & teks hasil AI —
//            byte gambar mentah TIDAK pernah disimpan (RNF-13).
// Kebutuhan: PF-13 (tahan kuota habis), RNF-13
// Terkait  : services/descriptionService.js, config.js (DESCRIPTION_CACHE_SIZE, DESCRIPTION_CACHE_TTL_MINUTES)

import { createHash } from 'node:crypto';

/** Kunci cache: hash gambar (bukan gambarnya) + bahasa. */
export function cacheKey(buffer, lang) {
  return `${createHash('sha256').update(buffer).digest('hex')}:${lang}`;
}

/**
 * @param {{ maxEntries: number, ttlMs: number, now?: () => number }} opsi  maxEntries 0 = cache mati.
 */
export function createDescriptionCache({ maxEntries, ttlMs, now = () => Date.now() }) {
  const map = new Map(); // Map menjaga urutan sisip → entri paling lama dipakai ada di depan (LRU)
  const stat = { hit: 0, miss: 0 };

  // [PF-13] Cadangan AI cloud gratis — cache hit: provider AI tidak dipanggil
  function get(key) {
    if (!maxEntries) return null;
    const entry = map.get(key);
    if (!entry || entry.expires <= now()) {
      if (entry) map.delete(key);
      stat.miss += 1;
      return null;
    }
    map.delete(key);
    map.set(key, entry); // tandai baru dipakai
    stat.hit += 1;
    return entry.value;
  }

  function set(key, value) {
    if (!maxEntries) return;
    map.delete(key);
    map.set(key, { value, expires: now() + ttlMs });
    while (map.size > maxEntries) map.delete(map.keys().next().value);
  }

  /** Untuk /health: jumlah entri & hit/miss saja (tanpa isi). */
  function info() {
    return { aktif: maxEntries > 0, entri: map.size, hit: stat.hit, miss: stat.miss };
  }

  return { get, set, info };
}

/**
 * Cache deskripsi di basis data (tabel cache_deskripsi) — dipakai bersama semua instance serverless (Vercel) dan tetap
 * ada setelah cold start. Isi & aturan sama dengan cache memori: kunci = hash gambar + bahasa, hanya teks hasil AI
 * (byte gambar TIDAK disimpan, RNF-13), umur terbatas, paling banyak `maxEntries` entri (yang paling lama tidak dipakai
 * dibuang). Galat basis data tidak pernah menggagalkan deskripsi: dianggap "tidak ada di cache".
 */
export function createDbDescriptionCache({ db, maxEntries, ttlMs, now = () => Date.now() }) {
  const stat = { hit: 0, miss: 0 };
  const upsert = db.driver === 'sqlite'
    ? 'INSERT INTO cache_deskripsi (kunci, hasil, kedaluwarsa, dipakai) VALUES (?, ?, ?, ?) ON CONFLICT(kunci) DO UPDATE SET ' +
      'hasil = excluded.hasil, kedaluwarsa = excluded.kedaluwarsa, dipakai = excluded.dipakai'
    : 'INSERT INTO cache_deskripsi (kunci, hasil, kedaluwarsa, dipakai) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE ' +
      'hasil = VALUES(hasil), kedaluwarsa = VALUES(kedaluwarsa), dipakai = VALUES(dipakai)';

  // [PF-13] Cadangan AI cloud gratis — cache hit: provider AI tidak dipanggil (berlaku untuk semua instance)
  async function get(key) {
    if (!maxEntries) return null;
    try {
      const row = await db.get('SELECT hasil, kedaluwarsa FROM cache_deskripsi WHERE kunci = ?', [key]);
      const t = now();
      if (!row || Number(row.kedaluwarsa) <= t) {
        if (row) await db.run('DELETE FROM cache_deskripsi WHERE kunci = ?', [key]);
        stat.miss += 1;
        return null;
      }
      await db.run('UPDATE cache_deskripsi SET dipakai = ? WHERE kunci = ?', [t, key]);
      stat.hit += 1;
      return JSON.parse(row.hasil);
    } catch (err) {
      console.warn(`Cache deskripsi tidak terbaca (${err.code || err.message}); AI dipanggil.`);
      stat.miss += 1;
      return null;
    }
  }

  async function set(key, value) {
    if (!maxEntries) return;
    const t = now();
    try {
      await db.run(upsert, [key, JSON.stringify(value), t + ttlMs, t]);
      await db.run('DELETE FROM cache_deskripsi WHERE kedaluwarsa <= ?', [t]);
      // Pangkas ke maxEntries: buang entri yang "dipakai" paling lama (dua kueri sederhana, sama di MySQL & SQLite).
      const batas = await db.get('SELECT dipakai FROM cache_deskripsi ORDER BY dipakai DESC LIMIT 1 OFFSET ?', [maxEntries]);
      if (batas) await db.run('DELETE FROM cache_deskripsi WHERE dipakai <= ?', [batas.dipakai]);
    } catch (err) {
      console.warn(`Cache deskripsi tidak tersimpan (${err.code || err.message}).`);
    }
  }

  /** Untuk /health: jumlah entri (semua instance) & hit/miss instance ini (tanpa isi). */
  async function info() {
    let entri = null;
    try {
      entri = maxEntries ? Number((await db.get('SELECT COUNT(*) AS n FROM cache_deskripsi'))?.n ?? 0) : 0;
    } catch {
      entri = null;
    }
    return { aktif: maxEntries > 0, penyimpanan: 'db', entri, hit: stat.hit, miss: stat.miss };
  }

  return { get, set, info };
}
