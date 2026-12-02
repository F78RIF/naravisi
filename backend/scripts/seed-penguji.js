// NaraVisi · backend/scripts/seed-penguji.js
// Fungsi   : Membuat akun penguji (pengguna Gratis) untuk reviewer Microsoft Edge Add-ons / penguji, sandi dari env.
// Pemakaian: (PowerShell, koneksi DB dari backend/.env atau variabel MYSQL_* + DB_SSL=true untuk TiDB Cloud)
//              $env:PENGUJI_EMAIL='penguji@naravisi.app'; $env:PENGUJI_PASSWORD='<sandi kuat>'; npm run db:penguji
//            atau isi PENGUJI_EMAIL/PENGUJI_PASSWORD di backend/.env lalu `cd backend; npm run db:penguji`.
//            Variabel $env: menimpa nilai .env. Sandi TIDAK pernah dicetak. Akun yang sudah ada tidak diubah.
// Terkait  : src/db/seed.js, src/lib/validate.js (EMAIL_RE), docs/EDGE_ADDONS.md, temuan TB-05
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/index.js';
import { seedTester } from '../src/db/seed.js';
import { EMAIL_RE } from '../src/lib/validate.js';

// TB-05: regex email dulu tertulis /^[^s@]+@.../ (backslash hilang) sehingga email berhuruf "s" selalu ditolak.
// Sekarang memakai EMAIL_RE yang sama dengan validasi registrasi. Normalisasi di bawah sengaja tanpa backslash.
const BOM = String.fromCharCode(0xfeff);
const CR = String.fromCharCode(13);
// Buang BOM & CR (file .env CRLF / ber-BOM dari Notepad atau Set-Content PowerShell).
const tanpaBomCr = (v) => {
  const s = (v || '').split(CR).join('');
  return s.startsWith(BOM) ? s.slice(1) : s;
};
// Untuk email/nama: juga buang spasi dan tanda kutip pembungkus ('...' atau "...").
const bersih = (v) => {
  const s = tanpaBomCr(v).trim();
  const kutip = s.length >= 2 && (s[0] === '"' || s[0] === "'") && s.at(-1) === s[0];
  return (kutip ? s.slice(1, -1) : s).trim();
};
// .env ber-BOM membuat --env-file membaca kunci baris pertama sebagai BOM + nama (mis. BOM + 'PENGUJI_EMAIL').
const env = (nama) => process.env[nama] ?? process.env[BOM + nama];
const email = bersih(env('PENGUJI_EMAIL')).toLowerCase();
// Sandi hanya dibuang BOM/CR-nya; spasi di dalam sandi dianggap disengaja.
const password = tanpaBomCr(env('PENGUJI_PASSWORD'));
const nama = bersih(env('PENGUJI_NAMA')) || 'Penguji NaraVisi';
if (!EMAIL_RE.test(email)) {
  // Email bukan rahasia: tampilkan nilai yang terbaca agar salah ketik/salah file .env mudah dilacak.
  console.error(`GAGAL: isi PENGUJI_EMAIL dengan email yang valid (terbaca: ${email ? JSON.stringify(email) : 'kosong'}).`);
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
