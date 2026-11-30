// NaraVisi · backend/scripts/seed-penguji.js
// Fungsi   : Membuat akun penguji (pengguna Gratis) untuk reviewer Microsoft Edge Add-ons / penguji, sandi dari env.
// Pemakaian: (PowerShell, koneksi DB dari backend/.env atau variabel MYSQL_* + DB_SSL=true untuk TiDB Cloud)
//              $env:PENGUJI_EMAIL='penguji@naravisi.app'; $env:PENGUJI_PASSWORD='<sandi kuat>'; npm run db:penguji
//            Sandi TIDAK pernah dicetak. Akun yang sudah ada tidak diubah.
// Terkait  : src/db/seed.js, docs/EDGE_ADDONS.md
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/index.js';
import { seedTester } from '../src/db/seed.js';

const email = (process.env.PENGUJI_EMAIL || '').trim().toLowerCase();
const password = process.env.PENGUJI_PASSWORD || '';
const nama = process.env.PENGUJI_NAMA || 'Penguji NaraVisi';
if (!/^[^s@]+@[^s@]+.[^s@]+$/.test(email)) {
  console.error('GAGAL: isi PENGUJI_EMAIL dengan email yang valid.');
  process.exit(1);
}
if (password.length < 12) {
  console.error('GAGAL: PENGUJI_PASSWORD minimal 12 karakter (akun ini dipakai orang lain).');
  process.exit(1);
}
const db = await createDb(loadConfig().db);
const dibuat = await seedTester(db, { nama, email, password });
console.log(dibuat ? `✔ Akun penguji ${email} dibuat (Gratis, 10 deskripsi/hari).` : `• Akun ${email} sudah ada — tidak diubah.`);
await db.close();
