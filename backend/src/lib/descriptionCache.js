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
