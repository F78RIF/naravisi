// NaraVisi · backend/scripts/env-arg.js
// Fungsi   : Memilih SATU berkas variabel untuk skrip basis data (db:migrate, db:penguji, vercel:lokal):
//            `--env <berkas>` (mis. `.env.tidb` atau hasil `vercel env pull`) MENGGANTIKAN backend/.env — .env tidak
//            dibaca sama sekali, jadi koneksi lokal tidak pernah tercampur dengan koneksi TiDB. Tanpa --env: backend/.env
//            bila ada (hanya lewat skrip npm, opsi --env-bawaan). Variabel yang sudah diatur di shell tetap menang. Nilai tidak pernah dicetak.
// Terkait  : scripts/migrate-db.js, scripts/seed-penguji.js, scripts/vercel-lokal.mjs, docs/DEPLOY_VERCEL.md

import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENV_BAWAAN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env');

/**
 * Muat `--env <berkas>`; tanpa --env, `--env-bawaan` (ditambahkan oleh skrip npm) memuat backend/.env bila ada.
 * Skrip yang dijalankan langsung (`node scripts/...`, mis. oleh tes) tanpa kedua opsi tidak membaca berkas apa pun.
 * Mengembalikan argumen lain.
 */
export function muatEnvArg(argvAwal = process.argv.slice(2), { bawaan = ENV_BAWAAN } = {}) {
  const pakaiBawaan = argvAwal.includes('--env-bawaan');
  const argv = argvAwal.filter((a) => a !== '--env-bawaan');
  const i = argv.indexOf('--env');
  if (i === -1) {
    if (pakaiBawaan && existsSync(bawaan)) process.loadEnvFile(bawaan);
    return argv;
  }
  const berkas = argv[i + 1];
  if (!berkas || !existsSync(berkas)) {
    console.error(`GAGAL: berkas --env tidak ditemukan: ${berkas ?? '(kosong)'}`);
    process.exit(1);
  }
  process.loadEnvFile(berkas);
  console.log(`Variabel   : dari ${path.basename(berkas)} (backend/.env tidak dibaca)`);
  return argv.filter((_, j) => j !== i && j !== i + 1);
}
