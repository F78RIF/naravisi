// NaraVisi · backend/src/server.js
// Fungsi   : Titik masuk server produksi: baca konfigurasi, siapkan DB, rangkai service, jalankan Express.
// Kebutuhan: semua RF (lewat routes.js)
// Terkait  : app.js, config.js, container.js, db/index.js

import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config.js';
import { createServices } from './container.js';
import { createDb } from './db/index.js';
import { schemaVersion } from './db/migrate.js';
import { seedAdmin, seedPlans } from './db/seed.js';
import { peringatanKunciGanda } from './lib/envFile.js';
import { createAiFor } from './services/aiFactory.js';

let config;
try {
  config = loadConfig();
} catch (err) {
  // Pesan jelas tanpa jejak tumpukan: apa yang salah dan cara memperbaikinya.
  console.error(`\nNaraVisi tidak dapat dijalankan (APP_ENV=${process.env.APP_ENV || 'development'}).`);
  console.error(err instanceof ConfigError ? err.message : `  - ${err.message}`);
  console.error('Perbaiki berkas backend/.env lalu jalankan ulang. Lihat backend/.env.example.\n');
  process.exit(1);
}
// TB-07: kunci ganda di .env (mis. dua baris ALLOWED_ORIGINS) — node memakai baris terakhir tanpa memberi tahu.
for (const pesan of peringatanKunciGanda('.env')) console.warn(pesan);
if (!process.env.JWT_SECRET) {
  console.warn(`PERINGATAN: JWT_SECRET kosong — memakai kunci pengembangan (NODE_ENV=${process.env.NODE_ENV}). Jangan dipakai orang lain.`);
}
const db = await createDb(config.db);
await seedPlans(db);
// Deploy online (Hugging Face Spaces) tidak punya terminal untuk "npm run db:setup": akun Admin awal dibuat dari env
// saat start bila belum ada. Akun yang sudah ada tidak diubah (sandi tidak ditimpa).
if (config.db.autoSetup && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const nama = process.env.ADMIN_NAME || 'Admin NaraVisi';
  if (await seedAdmin(db, { nama, email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })) {
    console.log(`✔ Akun Admin ${process.env.ADMIN_EMAIL} dibuat.`);
  }
}
if (config.db.ssl && !config.db.ssl.rejectUnauthorized) {
  console.warn('PERINGATAN: DB_SSL_REJECT_UNAUTHORIZED=false — sertifikat MySQL tidak diperiksa. Isi DB_SSL_CA sebagai gantinya.');
}
const skema = await schemaVersion(db);

const aiClient = createAiFor({ config, db });
const services = createServices({ db, config, aiClient });
const app = createApp(services);

app.listen(config.port, () => {
  console.log(`Mode              : ${config.appEnv}`);
  console.log(`NaraVisi API      : ${config.publicUrl}/api/v1`);
  console.log(`Dashboard Admin   : ${config.publicUrl}/admin/`);
  console.log(`Basis data        : ${config.db.driver === 'mysql' ? `MySQL ${config.db.host}:${config.db.port}/${config.db.database}${config.db.ssl ? ' (TLS)' : ''}` : `SQLite ${config.db.sqlitePath}`}`);
  console.log(`Versi skema DB    : ${skema}`);
  console.log(`Layanan AI        : ${config.aiMode === 'direct' ? `langsung dari Node (${config.ai.chain.join(' → ')}, tanpa BLIP)` : config.aiServiceUrl}`);
  console.log(`Pembayaran        : ${services.payments.mode}`);
  // ID extension bukan rahasia; ditampilkan agar origin yang benar-benar dipakai CORS mudah diperiksa (TB-07).
  console.log(`Origin diizinkan  : ${config.allowedOrigins.join(', ') || '(kosong)'}`);
});
