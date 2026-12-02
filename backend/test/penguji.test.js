// Akun penguji untuk reviewer Microsoft Edge Add-ons: dibuat dari env, sandi tidak dicetak, idempoten, bisa login.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { createSqliteDb } from '../src/db/index.js';
import { seedTester } from '../src/db/seed.js';
import { verifyPassword } from '../src/lib/password.js';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SANDI = 'sandi-penguji-uji-panjang';

describe('Akun penguji (scripts/seed-penguji.js)', () => {
  let dir;
  before(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'nv-penguji-'));
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  const jalan = (env) =>
    spawnSync(process.execPath, ['scripts/seed-penguji.js'], {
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

  it('seedTester langsung: idempoten', async () => {
    const db = await createSqliteDb(':memory:');
    assert.equal(await seedTester(db, { nama: 'P', email: 'p@uji.id', password: SANDI }), true);
    assert.equal(await seedTester(db, { nama: 'P', email: 'P@uji.id', password: SANDI }), false);
    await db.close();
  });
});
