// NaraVisi · backend/scripts/setup-db.js
// Fungsi   : Menyiapkan basis data: database & tabel, paket Premium, akun Admin.
// Pemakaian: npm run db:setup   (membaca .env). Di server online (Hugging Face) tidak perlu: server.js melakukan
//            hal yang sama otomatis saat start (DB_AUTO_SETUP, bawaan aktif).
// Kebutuhan: RF-23, RF-27
// Terkait  : src/db/index.js, src/db/seed.js
import { loadConfig } from '../src/config.js';
import { createDb, mysqlConnectionOptions, mysqlSchemaSql } from '../src/db/index.js';
import { seedAdmin, seedPlans } from '../src/db/seed.js';

const config = loadConfig();

if (config.db.driver === 'mysql') {
  const mysql = (await import('mysql2/promise')).default;
  // Opsi koneksi sama dengan server (termasuk TLS bila DB_SSL=true), tanpa nama database agar bisa CREATE DATABASE.
  const conn = await mysql.createConnection({
    ...mysqlConnectionOptions(config.db, { withDatabase: false }),
    multipleStatements: true,
  });
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${config.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await conn.query(`USE \`${config.db.database}\``);
  await conn.query(mysqlSchemaSql());
  await conn.end();
  console.log(`✔ Database "${config.db.database}" dan tabel siap.`);
}

const db = await createDb(config.db);
const plans = await seedPlans(db);
console.log(plans ? `✔ ${plans} paket Premium ditambahkan.` : '• Paket Premium sudah ada.');

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (email && password) {
  const created = await seedAdmin(db, { nama: process.env.ADMIN_NAME || 'Admin NaraVisi', email, password });
  console.log(created ? `✔ Akun Admin ${email} dibuat.` : `• Akun ${email} sudah ada.`);
} else {
  console.log('• ADMIN_EMAIL/ADMIN_PASSWORD kosong — akun Admin tidak dibuat.');
}
await db.close();
