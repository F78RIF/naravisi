// Akun penguji untuk reviewer Microsoft Edge Add-ons: dibuat dari env, sandi tidak dicetak, idempoten, bisa login.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { createSqliteDb } from '../src/db/index.js';
import { resetTesterPassword, seedAdmin, seedTester } from '../src/db/seed.js';
import { verifyPassword } from '../src/lib/password.js';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SANDI = 'sandi-penguji-uji-panjang';

describe('Akun penguji (scripts/seed-penguji.js)', () => {
  let dir;
  before(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'nv-penguji-'));
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  const jalan = (env, opsi = []) =>
    spawnSync(process.execPath, ['scripts/seed-penguji.js', ...opsi], {
      cwd: backendDir,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: 'test', DB_DRIVER: 'sqlite', SQLITE_PATH: path.join(dir, 'uji.sqlite'), ...env },
    });

  it('membuat pengguna biasa (bukan Admin); sandi tidak tercetak; menjalankan ulang tidak mengubah apa pun', async () => {
    const r1 = jalan({ PENGUJI_EMAIL: 'Penguji@Uji.id', PENGUJI_PASSWORD: SANDI });
    assert.equal(r1.status, 0, r1.stderr);
    assert.match(r1.stdout, /Akun penguji penguji@uji\.id dibuat/);
    assert.doesNotMatch(r1.stdout + r1.stderr, new RegExp(SANDI));
    const r2 = jalan({ PENGUJI_EMAIL: 'penguji@uji.id', PENGUJI_PASSWORD: 'sandi-lain-yang-panjang' });
    assert.equal(r2.status, 0);
    assert.match(r2.stdout, /sudah ada — tidak diubah/);

    const db = await createSqliteDb(path.join(dir, 'uji.sqlite'));
    const u = await db.get('SELECT peran, status_akun, kata_sandi FROM users WHERE email = ?', ['penguji@uji.id']);
    assert.equal(u.peran, 'pengguna');
    assert.equal(u.status_akun, 'aktif');
    assert.equal(await verifyPassword(SANDI, u.kata_sandi), true); // sandi pertama tetap
    assert.ok(await db.get('SELECT 1 FROM pengaturan_aksesibilitas pa JOIN users u ON u.user_id = pa.user_id WHERE u.email = ?', ['penguji@uji.id']));
    await db.close();
  });

  it('email tidak valid / sandi < 12 karakter → ditolak (kode 1)', () => {
    assert.match(jalan({ PENGUJI_EMAIL: 'bukan-email', PENGUJI_PASSWORD: SANDI }).stderr, /PENGUJI_EMAIL/);
    const r = jalan({ PENGUJI_EMAIL: 'a@uji.id', PENGUJI_PASSWORD: 'pendek' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /minimal 12 karakter/);
  });

  it('TB-05: email berhuruf "s" & titik (mis. naravisi.reviewer@gmail.com) diterima; spasi/kutip/CR dibuang', async () => {
    const r = jalan({ PENGUJI_EMAIL: ' "Naravisi.Reviewer@gmail.com"\r ', PENGUJI_PASSWORD: SANDI });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Akun penguji naravisi\.reviewer@gmail\.com dibuat/);
    const salah = jalan({ PENGUJI_EMAIL: 'naravisi reviewer@gmail.com', PENGUJI_PASSWORD: SANDI });
    assert.equal(salah.status, 1);
    assert.match(salah.stderr, /terbaca: "naravisi reviewer@gmail\.com"/);
    assert.match(jalan({ PENGUJI_PASSWORD: SANDI }).stderr, /terbaca: kosong/);
  });

  it('TB-05: nilai dibaca dari backend/.env lewat --env-file (seperti npm run db:penguji), juga bila .env ber-BOM & CRLF', () => {
    const envFile = path.join(dir, 'penguji.env');
    writeFileSync(envFile, `${String.fromCharCode(0xfeff)}PENGUJI_EMAIL=sasa.reviewer@gmail.com\r\nPENGUJI_PASSWORD=${SANDI}\r\n`);
    const r = spawnSync(process.execPath, [`--env-file=${envFile}`, 'scripts/seed-penguji.js'], {
      cwd: backendDir,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: 'test', DB_DRIVER: 'sqlite', SQLITE_PATH: path.join(dir, 'uji.sqlite') },
    });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /sasa\.reviewer@gmail\.com dibuat/);
    assert.doesNotMatch(r.stdout + r.stderr, new RegExp(SANDI));
  });

  it('--reset-sandi: tanpa opsi akun lama tidak diubah; dengan opsi sandi diganti, data lain tetap; opsi asing ditolak', async () => {
    const db0 = path.join(dir, 'reset.sqlite');
    const jalanDb = (env, opsi) => jalan({ SQLITE_PATH: db0, ...env }, opsi);
    assert.equal(jalanDb({ PENGUJI_EMAIL: 'reviewer@uji.id', PENGUJI_PASSWORD: SANDI }).status, 0);
    const SANDI2 = 'sandi-baru-penguji-yang-panjang';
    const tanpa = jalanDb({ PENGUJI_EMAIL: 'reviewer@uji.id', PENGUJI_PASSWORD: SANDI2 });
    assert.equal(tanpa.status, 0);
    assert.match(tanpa.stdout, /sudah ada — tidak diubah.*--reset-sandi/);
    const dengan = jalanDb({ PENGUJI_EMAIL: 'reviewer@uji.id', PENGUJI_PASSWORD: SANDI2 }, ['--reset-sandi']);
    assert.equal(dengan.status, 0, dengan.stderr);
    assert.match(dengan.stdout, /Sandi akun penguji reviewer@uji\.id diganti/);
    assert.doesNotMatch(dengan.stdout + dengan.stderr, new RegExp(SANDI2));
    const asing = jalanDb({ PENGUJI_EMAIL: 'reviewer@uji.id', PENGUJI_PASSWORD: SANDI2 }, ['--hapus']);
    assert.equal(asing.status, 1);
    assert.match(asing.stderr, /opsi tidak dikenal: --hapus/);

    const db = await createSqliteDb(db0);
    const u = await db.get("SELECT nama, peran, status_akun, kata_sandi FROM users WHERE email = 'reviewer@uji.id'");
    assert.equal(await verifyPassword(SANDI2, u.kata_sandi), true);
    assert.equal(await verifyPassword(SANDI, u.kata_sandi), false);
    assert.deepEqual([u.nama, u.peran, u.status_akun], ['Penguji NaraVisi', 'pengguna', 'aktif']);
    await db.close();
  });

  it('resetTesterPassword: akun tidak ada → "tidak-ada"; Admin tidak bisa ditimpa ("bukan-pengguna"); skrip keluar 1', async () => {
    const db = await createSqliteDb(':memory:');
    assert.equal(await resetTesterPassword(db, { email: 'x@uji.id', password: SANDI }), 'tidak-ada');
    await seedAdmin(db, { nama: 'A', email: 'admin@uji.id', password: 'sandi-admin-asli-panjang' });
    assert.equal(await resetTesterPassword(db, { email: 'ADMIN@uji.id', password: SANDI }), 'bukan-pengguna');
    const a = await db.get("SELECT kata_sandi FROM users WHERE email = 'admin@uji.id'");
    assert.equal(await verifyPassword('sandi-admin-asli-panjang', a.kata_sandi), true);
    await db.close();

    const dbFile = path.join(dir, 'admin.sqlite');
    const f = await createSqliteDb(dbFile);
    await seedAdmin(f, { nama: 'A', email: 'admin@uji.id', password: 'sandi-admin-asli-panjang' });
    await f.close();
    const r = jalan({ SQLITE_PATH: dbFile, PENGUJI_EMAIL: 'admin@uji.id', PENGUJI_PASSWORD: SANDI }, ['--reset-sandi']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /bukan akun pengguna biasa/);
  });

  it('seedTester langsung: idempoten', async () => {
    const db = await createSqliteDb(':memory:');
    assert.equal(await seedTester(db, { nama: 'P', email: 'p@uji.id', password: SANDI }), true);
    assert.equal(await seedTester(db, { nama: 'P', email: 'P@uji.id', password: SANDI }), false);
    await db.close();
  });
});
