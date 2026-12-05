// Tes state & konfigurasi serverless (Vercel): bawaan VERCEL=1, batas login di DB (lintas instance, jendela waktu),
// cache deskripsi di DB (TTL, pangkas, galat DB = miss), batas gambar/body.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig, MAX_BODY_BYTES, MAX_IMAGE_BYTES_LIMIT } from '../src/config.js';
import { createSqliteDb } from '../src/db/index.js';
import { createDbDescriptionCache } from '../src/lib/descriptionCache.js';
import { createFailureLimiter } from '../src/lib/rateLimit.js';

describe('Konfigurasi serverless', () => {
  it('VERCEL=1: pool 3, tanpa auto-setup/migrasi saat start, AI direct, TRUST_PROXY 1, cache di DB', () => {
    const c = loadConfig({ NODE_ENV: 'test', VERCEL: '1' });
    assert.equal(c.serverless, true);
    assert.equal(c.db.poolSize, 3);
    assert.equal(c.db.autoSetup, false);
    assert.equal(c.db.migrateOnStart, false);
    assert.equal(c.aiMode, 'direct');
    assert.equal(c.trustProxy, 1);
    assert.equal(c.descriptionCacheStore, 'db');
  });

  it('server biasa: pool 10, migrasi saat start, AI service, TRUST_PROXY 0 di development', () => {
    const c = loadConfig({ NODE_ENV: 'test' });
    assert.equal(c.serverless, false);
    assert.equal(c.db.poolSize, 10);
    assert.equal(c.db.migrateOnStart, true);
    assert.equal(c.aiMode, 'service');
    assert.equal(c.trustProxy, 0);
    assert.equal(loadConfig({ NODE_ENV: 'test', VERCEL: '1', AI_SERVICE_URL: 'http://x' }).aiMode, 'service');
  });

  it('MAX_IMAGE_BYTES di atas 3 MB dipotong (body ≤ 4 MB); PUBLIC_URL dari domain produksi Vercel', () => {
    assert.equal(MAX_BODY_BYTES, 4 * 1024 * 1024);
    assert.equal(loadConfig({ NODE_ENV: 'test', MAX_IMAGE_BYTES: '5242880' }).maxImageBytes, MAX_IMAGE_BYTES_LIMIT);
    assert.equal(loadConfig({ NODE_ENV: 'test', MAX_IMAGE_BYTES: '1000000' }).maxImageBytes, 1000000);
    assert.equal(loadConfig({ NODE_ENV: 'test', VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'naravisi.vercel.app' }).publicUrl,
      'https://naravisi.vercel.app');
  });

  it('mode direct production: GEMINI_API_KEY & model wajib, rantai harus diawali gemini', () => {
    const dasar = {
      APP_ENV: 'production', VERCEL: '1', JWT_SECRET: 'x'.repeat(40), ALLOWED_ORIGINS: 'chrome-extension://a',
      MIDTRANS_SERVER_KEY: 'SB-Mid-server-uji', DB_DRIVER: 'mysql', MYSQL_HOST: 'h', MYSQL_USER: 'u', MYSQL_PASSWORD: 'p',
      MYSQL_DATABASE: 'd', ADMIN_EMAIL: 'a@b.id', ADMIN_PASSWORD: 'sandi-admin-123', VERCEL_PROJECT_PRODUCTION_URL: 'n.vercel.app',
    };
    assert.throws(() => loadConfig(dasar), (e) => e.problems.some((p) => /GEMINI_API_KEY/.test(p)));
    assert.throws(() => loadConfig({ ...dasar, GEMINI_API_KEY: 'k', GEMINI_MODELS: 'm', CAPTION_CHAIN: 'openrouter,gemini' }),
      (e) => e.problems.some((p) => /gemini/i.test(p)));
    assert.equal(loadConfig({ ...dasar, GEMINI_API_KEY: 'k', GEMINI_MODELS: 'm' }).aiMode, 'direct');
  });
});

describe('Batas login gagal di basis data', () => {
  const jam = (t) => ({ now: () => new Date(t.v) });

  it('dua instance (limiter berbeda, DB sama) menghitung bersama; terkunci setelah max; lepas setelah jendela', async () => {
    const db = await createSqliteDb(':memory:');
    const t = { v: Date.parse('2026-12-05T00:00:00Z') };
    const a = createFailureLimiter({ db, lingkup: 'akun', max: 3, windowMs: 60000, clock: jam(t) });
    const b = createFailureLimiter({ db, lingkup: 'akun', max: 3, windowMs: 60000, clock: jam(t) });
    await a.fail('x@uji.id');
    await b.fail('x@uji.id');
    assert.equal(await a.blockedFor('x@uji.id'), 0);
    await a.fail('x@uji.id');
    assert.equal(await b.blockedFor('x@uji.id'), 60000);
    const row = await db.get('SELECT kunci FROM batas_login');
    assert.match(row.kunci, /^[0-9a-f]{64}$/); // hanya hash, email tidak disimpan
    t.v += 60001;
    assert.equal(await a.blockedFor('x@uji.id'), 0);
    await a.fail('x@uji.id'); // jendela baru → hitungan mulai dari 1
    assert.equal(Number((await db.get('SELECT jumlah FROM batas_login')).jumlah), 1);
    await b.reset('x@uji.id');
    assert.equal((await db.all('SELECT * FROM batas_login')).length, 0);
  });

  it('lingkup berbeda tidak saling mengunci', async () => {
    const db = await createSqliteDb(':memory:');
    const t = { v: 0 };
    const akun = createFailureLimiter({ db, lingkup: 'akun', max: 1, windowMs: 1000, clock: jam(t) });
    const ip = createFailureLimiter({ db, lingkup: 'akun-ip', max: 1, windowMs: 1000, clock: jam(t) });
    await akun.fail('k');
    assert.ok((await akun.blockedFor('k')) > 0);
    assert.equal(await ip.blockedFor('k'), 0);
  });
});

describe('Cache deskripsi di basis data', () => {
  it('hit lintas instance, kedaluwarsa, pangkas ke maxEntries (yang paling lama tidak dipakai dibuang)', async () => {
    const db = await createSqliteDb(':memory:');
    const t = { v: 1000 };
    const buat = () => createDbDescriptionCache({ db, maxEntries: 2, ttlMs: 5000, now: () => t.v });
    const a = buat();
    const b = buat();
    await a.set('k1', { text: 'satu' });
    t.v += 1;
    await a.set('k2', { text: 'dua' });
    t.v += 1;
    assert.deepEqual(await b.get('k1'), { text: 'satu' }); // k1 dipakai lagi → lebih baru dari k2
    t.v += 1;
    await b.set('k3', { text: 'tiga' });
    assert.equal(await a.get('k2'), null);
    assert.deepEqual(await a.get('k1'), { text: 'satu' });
    assert.equal((await a.info()).entri, 2);
    t.v += 6000;
    assert.equal(await a.get('k3'), null);
    assert.deepEqual(await a.info(), { aktif: true, penyimpanan: 'db', entri: 1, hit: 1, miss: 2 }); // hit/miss per instance
  });

  it('galat basis data → dianggap miss, deskripsi tetap jalan; maxEntries 0 = mati', async () => {
    const rusak = { driver: 'sqlite', get: async () => { throw new Error('DB mati'); }, run: async () => { throw new Error('DB mati'); } };
    const c = createDbDescriptionCache({ db: rusak, maxEntries: 10, ttlMs: 1000 });
    const peringatan = console.warn;
    console.warn = () => {};
    try {
      assert.equal(await c.get('k'), null);
      await c.set('k', { text: 'x' });
      assert.equal((await c.info()).entri, null);
    } finally {
      console.warn = peringatan;
    }
    const mati = createDbDescriptionCache({ db: await createSqliteDb(':memory:'), maxEntries: 0, ttlMs: 1000 });
    await mati.set('k', { text: 'x' });
    assert.equal(await mati.get('k'), null);
  });
});
