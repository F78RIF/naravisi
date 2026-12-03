// NaraVisi · backend/src/lib/envFile.js
// Fungsi   : Memeriksa berkas .env untuk kunci yang ditulis lebih dari sekali (hanya NAMA kunci yang dilaporkan).
// Kebutuhan: RNF-07 (CORS ALLOWED_ORIGINS), temuan TB-07
// Terkait  : server.js, docs/testing/BLACKBOX_NaraVisi.md (TB-07)
//
// TB-07: backend/.env memuat dua baris ALLOWED_ORIGINS. `node --env-file` memakai baris TERAKHIR, sehingga ID
// Chrome Web Store di baris pertama diam-diam diabaikan dan CORS menolak extension versi toko.

import { readFileSync } from 'node:fs';

/**
 * Mengembalikan kunci yang muncul lebih dari sekali beserta nomor barisnya, mis.
 * [{ kunci: 'ALLOWED_ORIGINS', baris: [12, 30] }]. Nilai tidak pernah dibaca/dikembalikan.
 */
export function kunciGanda(teks) {
  const posisi = new Map();
  String(teks)
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .forEach((line, i) => {
      const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
      if (!m) return;
      posisi.set(m[1], [...(posisi.get(m[1]) ?? []), i + 1]);
    });
  return [...posisi].filter(([, baris]) => baris.length > 1).map(([kunci, baris]) => ({ kunci, baris }));
}

/** Pesan peringatan untuk berkas .env (kosong bila berkas tidak ada atau tidak ada kunci ganda). */
export function peringatanKunciGanda(path = '.env') {
  let teks;
  try {
    teks = readFileSync(path, 'utf8');
  } catch {
    return [];
  }
  return kunciGanda(teks).map(
    ({ kunci, baris }) =>
      `PERINGATAN: ${path} menulis ${kunci} ${baris.length} kali (baris ${baris.join(', ')}). ` +
      `Yang dipakai hanya baris ${baris.at(-1)} (terakhir); hapus baris lainnya agar tidak membingungkan.`,
  );
}
