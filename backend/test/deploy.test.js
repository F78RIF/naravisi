// Deploy online (Hugging Face Spaces + MySQL online): TLS MySQL, skema otomatis di basis data kosong, beranda server.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { loadConfig, mysqlSslFrom } from '../src/config.js';
import { ensureMysqlSchema, mysqlConnectionOptions, mysqlSchemaStatements } from '../src/db/index.js';
import { startTestApp } from './support/testApp.js';

// Bukan sertifikat sungguhan — hanya bentuk PEM untuk menguji pembacaan.
const PEM = '-----BEGIN CERTIFICATE-----\nTUlJQ0FURVNUU0FKQQ==\n-----END CERTIFICATE-----';

describe('Deploy: TLS ke MySQL online (DB_SSL)', () => {
  it('DB_SSL kosong/false → tanpa TLS (MySQL lokal tetap seperti dulu)', () => {
    for (const v of [undefined, '', 'false', '0', 'no']) assert.equal(mysqlSslFrom({ DB_SSL: v }), null, String(v));
    assert.equal(loadConfig({ NODE_ENV: 'test' }).db.ssl, null);
  });

  it('DB_SSL=true tanpa CA → TLS ≥ 1.2, sertifikat server tetap diperiksa (cukup untuk TiDB Cloud)', () => {
    assert.deepEqual(mysqlSslFrom({ DB_SSL: 'true' }), { minVersion: 'TLSv1.2', rejectUnauthorized: true });
  });

  it('DB_SSL_CA berisi PEM dengan "\\n" tertulis, atau base64 PEM → dibaca sebagai PEM utuh (CA Aiven)', () => {
    const escaped = PEM.replace(/\n/g, '\\n');
    assert.equal(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA: escaped }).ca, PEM);
    assert.equal(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA: Buffer.from(PEM).toString('base64') }).ca, PEM);
    assert.equal(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA: PEM }).ca, PEM);
  });

  it('DB_SSL_CA_FILE → isi berkas dipakai; berkas tidak ada → galat jelas', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'nv-ca-'));
    try {
      const file = path.join(dir, 'ca.pem');
      writeFileSync(file, `${PEM}\n`);
      assert.equal(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA_FILE: file }).ca, PEM);
      assert.throws(() => mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA_FILE: path.join(dir, 'tidak-ada.pem') }), /DB_SSL_CA_FILE tidak dapat dibaca/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('nilai salah ditolak dengan pesan yang menyebut variabelnya', () => {
    assert.throws(() => mysqlSslFrom({ DB_SSL: 'mungkin' }), /DB_SSL harus true atau false/);
    assert.throws(() => mysqlSslFrom({ DB_SSL: 'true', DB_SSL_CA: 'bukan sertifikat!' }), /DB_SSL_CA bukan sertifikat PEM/);
  });

  it('DB_SSL_REJECT_UNAUTHORIZED=false hanya mematikan pemeriksaan bila diminta', () => {
    assert.equal(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'false' }).rejectUnauthorized, false);
    assert.equal(mysqlSslFrom({ DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: '' }).rejectUnauthorized, true);
  });

  it('opsi koneksi mysql2: ssl hanya ada bila DB_SSL=true; db:setup bisa tanpa nama database', () => {
    const base = loadConfig({ NODE_ENV: 'test', MYSQL_HOST: 'db.contoh', MYSQL_PORT: '4000' }).db;
    assert.equal('ssl' in mysqlConnectionOptions(base), false);
    assert.equal(mysqlConnectionOptions(base).port, 4000);
    const tls = loadConfig({ NODE_ENV: 'test', DB_SSL: 'true' }).db;
    assert.deepEqual(mysqlConnectionOptions(tls).ssl, { minVersion: 'TLSv1.2', rejectUnauthorized: true });
    assert.equal('database' in mysqlConnectionOptions(tls, { withDatabase: false }), false);
    assert.equal(mysqlConnectionOptions(tls).enableKeepAlive, true);
  });

  it('production + DB_SSL=true tetap diterima (TLS tidak mengubah syarat lain)', () => {
    const PROD = {
      APP_ENV: 'production', JWT_SECRET: 'k'.repeat(48), PUBLIC_URL: 'https://nama-naravisi.hf.space',
      ALLOWED_ORIGINS: 'chrome-extension://abc', MIDTRANS_SERVER_KEY: 'kunci-sandbox-palsu-uji', DB_DRIVER: 'mysql',
      MYSQL_HOST: 'gateway01.contoh.tidbcloud.com', MYSQL_PORT: '4000', MYSQL_USER: 'abc.root', MYSQL_PASSWORD: 'sandi-uji-panjang',
      MYSQL_DATABASE: 'naravisi', ADMIN_EMAIL: 'admin@naravisi.example', ADMIN_PASSWORD: 'sandi-admin-uji-panjang', DB_SSL: 'true',
    };
    const config = loadConfig(PROD);
    assert.equal(config.db.ssl.rejectUnauthorized, true);
    assert.equal(config.db.autoSetup, true);
    assert.equal(loadConfig({ ...PROD, DB_AUTO_SETUP: 'false' }).db.autoSetup, false);
  });
});

describe('Deploy: skema dibuat otomatis di MySQL kosong', () => {
  it('schema.mysql.sql dipecah menjadi pernyataan CREATE TABLE IF NOT EXISTS tanpa komentar', () => {
    const st = mysqlSchemaStatements();
    assert.ok(st.length >= 8, `jumlah pernyataan ${st.length}`);
    for (const s of st) {
      assert.match(s, /^CREATE TABLE IF NOT EXISTS \w+ \(/);
      assert.doesNotMatch(s, /^--/m);
      assert.doesNotMatch(s, /;\s*$/);
    }
    assert.equal(st.filter((s) => s.startsWith('CREATE TABLE IF NOT EXISTS users ')).length, 1);
  });

  function fakeMysql(hasUsers) {
    const runs = [];
    return {
      runs,
      driver: 'mysql',
      async all(sql) {
        assert.match(sql, /information_schema\.TABLES/);
        return hasUsers ? [{ name: 'users' }] : [];
      },
      async run(sql) {
        runs.push(sql);
        return { changes: 0 };
      },
    };
  }

  it('tabel users belum ada → semua tabel dibuat berurutan (users lebih dulu karena dirujuk foreign key)', async () => {
    const db = fakeMysql(false);
    const n = await ensureMysqlSchema(db);
    assert.equal(n, mysqlSchemaStatements().length);
    assert.equal(db.runs.length, n);
    assert.match(db.runs[0], /^CREATE TABLE IF NOT EXISTS users /);
  });

  it('tabel users sudah ada → tidak menjalankan apa pun (data tidak disentuh)', async () => {
    const db = fakeMysql(true);
    assert.equal(await ensureMysqlSchema(db), 0);
    assert.deepEqual(db.runs, []);
  });
});

describe('Deploy: beranda server (halaman Space)', () => {
  let app;
  before(async () => {
    app = await startTestApp();
  });
  after(() => app.close());

  it('GET / → halaman HTML berbahasa Indonesia dengan tautan status & Admin, berheader keamanan', async () => {
    const res = await app.api('GET', '/');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.match(res.body, /<html lang="id">/);
    assert.match(res.body, /Server NaraVisi berjalan/);
    assert.ok(res.body.includes('href="api/v1/health"'));
    assert.ok(res.body.includes('href="admin/"'));
    assert.match(res.body, /Sandbox/);
    assert.ok(res.headers.get('content-security-policy'));
  });
});
