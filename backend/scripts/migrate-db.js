// NaraVisi · backend/scripts/migrate-db.js
// Fungsi   : `npm run db:migrate` — menyiapkan/memigrasi skema basis data SEKALI dari komputer pemilik proyek (bukan di
//            setiap cold start serverless): CREATE DATABASE bila belum ada, semua tabel (schema.mysql.sql), migrasi
//            berversi (db/migrate.js, termasuk v3: batas_login, istirahat_provider, cache_deskripsi), paket Premium,
//            dan akun Admin dari ADMIN_EMAIL/ADMIN_PASSWORD bila diisi. Aman dijalankan ulang (idempoten, hanya menambah).
//            Hanya butuh variabel basis data (MYSQL_*, DB_SSL). Sandi & kunci tidak pernah dicetak.
// Pemakaian: cd backend
//            npm run db:migrate                          (membaca backend/.env)
//            npm run db:migrate -- --env .env.tidb       (berkas lain, mis. koneksi TiDB Cloud Starter, port 4000, TLS)
// Kebutuhan: deploy Vercel (serverless), RF-23, RF-27
// Terkait  : src/db/index.js, src/db/migrate.js, src/db/seed.js, scripts/env-arg.js, docs/DEPLOY_VERCEL.md

import { dbConfigFrom } from '../src/config.js';
import { createDb } from '../src/db/index.js';
import { SCHEMA_VERSION, schemaVersion } from '../src/db/migrate.js';
import { seedAdmin, seedPlans } from '../src/db/seed.js';
import { muatEnvArg } from './env-arg.js';

const sisa = muatEnvArg();
if (sisa.length) {
  console.error(`GAGAL: opsi tidak dikenal: ${sisa.join(' ')} (yang tersedia: --env <berkas>).`);
  process.exit(1);
}

let cfg;
try {
  // Selalu boleh membuat & memigrasi di sini (berbeda dengan fungsi serverless yang hanya memeriksa).
  cfg = { ...dbConfigFrom(process.env), autoSetup: true, migrateOnStart: true, poolSize: 2 };
} catch (err) {
  console.error(`GAGAL: ${err.message}`);
  process.exit(1);
}
const tujuan = cfg.driver === 'mysql' ? `MySQL ${cfg.host}:${cfg.port}/${cfg.database}${cfg.ssl ? ' (TLS)' : ' (TANPA TLS)'}` : `SQLite ${cfg.sqlitePath}`;
console.log(`Basis data : ${tujuan}`);
if (cfg.driver === 'mysql' && /tidbcloud\.com$/i.test(cfg.host) && !cfg.ssl) {
  console.error('GAGAL: TiDB Cloud mewajibkan TLS. Isi DB_SSL=true (port 4000).');
  process.exit(1);
}

let db;
try {
  db = await createDb(cfg); // CREATE DATABASE/tabel bila perlu + migrasi berversi
  const versi = await schemaVersion(db);
  console.log(`✔ Skema versi ${versi} (aplikasi butuh ${SCHEMA_VERSION}).`);
  const plans = await seedPlans(db);
  console.log(plans ? `✔ ${plans} paket Premium ditambahkan.` : '• Paket Premium sudah ada.');
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const dibuat = await seedAdmin(db, { nama: process.env.ADMIN_NAME || 'Admin NaraVisi', email, password });
    console.log(dibuat ? `✔ Akun Admin ${email} dibuat.` : `• Akun Admin ${email} sudah ada (sandi tidak diubah).`);
  } else {
    console.log('• ADMIN_EMAIL/ADMIN_PASSWORD kosong — akun Admin tidak dibuat.');
  }
  if (versi !== SCHEMA_VERSION) process.exitCode = 1;
} catch (err) {
  console.error(`GAGAL: ${err.code ? `${err.code} — ` : ''}${err.message}`);
  process.exitCode = 1;
} finally {
  await db?.close?.();
}
