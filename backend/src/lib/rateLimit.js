// NaraVisi · backend/src/lib/rateLimit.js
// Fungsi   : Pembatas percobaan login gagal yang disimpan di basis data (tabel batas_login), sehingga tetap berlaku
//            walau permintaan dilayani instance serverless yang berbeda (Vercel) atau server dinyalakan ulang.
//            Kunci disimpan sebagai hash SHA-256 (email & IP mentah tidak pernah ditulis ke basis data).
// Kebutuhan: RNF-09
// Terkait  : services/accountService.js, db/schema.*.sql (batas_login), db/migrate.js (versi 3)

import { createHash } from 'node:crypto';

const hashKunci = (lingkup, key) => createHash('sha256').update(`naravisi-batas:${lingkup}|${key}`).digest('hex');

/**
 * Pembatas percobaan (hasil evaluasi Fase 7, E-01; serverless-safe sejak 1.2.2).
 * `lingkup` membedakan beberapa pembatas di tabel yang sama (mis. 'ip' dan 'akun').
 * Penambahan atomik dengan satu pernyataan UPSERT: dua instance yang mencatat kegagalan bersamaan tidak saling menimpa.
 */
export function createFailureLimiter({ db, lingkup, max, windowMs, clock }) {
  const upsert = db.driver === 'sqlite'
    ? `INSERT INTO batas_login (kunci, jumlah, reset_at) VALUES (?, 1, ?)
       ON CONFLICT(kunci) DO UPDATE SET
         jumlah = CASE WHEN batas_login.reset_at <= ? THEN 1 ELSE batas_login.jumlah + 1 END,
         reset_at = CASE WHEN batas_login.reset_at <= ? THEN excluded.reset_at ELSE batas_login.reset_at END`
    : `INSERT INTO batas_login (kunci, jumlah, reset_at) VALUES (?, 1, ?)
       ON DUPLICATE KEY UPDATE
         jumlah = IF(reset_at <= ?, 1, jumlah + 1),
         reset_at = IF(reset_at <= ?, VALUES(reset_at), reset_at)`;

  return {
    /** Sisa milidetik penguncian, atau 0 bila boleh mencoba. */
    async blockedFor(key) {
      const now = clock.now().getTime();
      const e = await db.get('SELECT jumlah, reset_at FROM batas_login WHERE kunci = ?', [hashKunci(lingkup, key)]);
      if (!e || Number(e.reset_at) <= now) return 0;
      return Number(e.jumlah) >= max ? Number(e.reset_at) - now : 0;
    },
    async fail(key) {
      const now = clock.now().getTime();
      await db.run(upsert, [hashKunci(lingkup, key), now + windowMs, now, now]);
      // Bersihkan baris kedaluwarsa (semua lingkup) agar tabel tidak tumbuh tanpa batas.
      await db.run('DELETE FROM batas_login WHERE reset_at <= ?', [now]);
    },
    async reset(key) {
      await db.run('DELETE FROM batas_login WHERE kunci = ?', [hashKunci(lingkup, key)]);
    },
  };
}
