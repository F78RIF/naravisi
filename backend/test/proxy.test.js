// NaraVisi · backend/test/proxy.test.js
// Fungsi   : Tes di belakang reverse proxy (Back4app, ngrok, nginx), dari temuan uji Back4app 1 Des 2026 09.35 WITA:
//            (a) HSTS tidak terkirim, (b) login salah berulang tidak pernah 429. Memakai adaptor Express asli (app.js).
// Kebutuhan: RNF-07, RNF-09
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createApp, HSTS } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { kunciAkun, LOGIN_MAX_PER_AKUN, LOGIN_MAX_PER_IP } from '../src/services/accountService.js';
import { startTestApp } from './support/testApp.js';

const PROD = {
  APP_ENV: 'production',
  JWT_SECRET: 'k'.repeat(48),
  PUBLIC_URL: 'https://naravisi.example',
  ALLOWED_ORIGINS: 'chrome-extension://pkkfgojmmeddfaagcajmgamghbienlhh',
  MIDTRANS_SERVER_KEY: 'kunci-sandbox-palsu-uji',
  MIDTRANS_IS_PRODUCTION: 'false',
  DB_DRIVER: 'mysql',
  MYSQL_HOST: 'mysql',
  MYSQL_USER: 'naravisi',
  MYSQL_PASSWORD: 'sandi-mysql-uji-panjang',
  MYSQL_DATABASE: 'naravisi',
  ADMIN_EMAIL: 'admin@naravisi.example',
  ADMIN_PASSWORD: 'sandi-admin-uji-panjang',
};

async function express(env = {}) {
  const t = await startTestApp({ env });
  const server = createApp(t.services).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const get = (headers = {}) => fetch(`${base}/health`, { headers });
  const login = (email, kata_sandi, headers = {}) =>
    fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ email, kata_sandi }),
    });
  return { t, get, login, close: async () => { server.close(); await t.close(); } };
}

describe('Di belakang reverse proxy: HSTS (temuan a)', () => {
  // [RNF-07] HTTPS/TLS — diuji: production + PUBLIC_URL https → HSTS selalu, walau proxy dalam meneruskan "http"
  it('production + PUBLIC_URL https:// → HSTS di setiap respons (X-Forwarded-Proto http / tidak ada)', async () => {
    const s = await express(PROD);
    try {
      for (const headers of [{}, { 'x-forwarded-proto': 'http' }, { 'x-forwarded-proto': 'https', 'x-forwarded-for': '203.0.113.5' }]) {
        const r = await s.get(headers);
        assert.equal(r.headers.get('strict-transport-security'), HSTS, JSON.stringify(headers));
      }
      assert.match(HSTS, /max-age=(\d+); includeSubDomains/);
      assert.ok(Number(/max-age=(\d+)/.exec(HSTS)[1]) >= 15552000);
    } finally {
      await s.close();
    }
  });

  it('development + TRUST_PROXY=1 + X-Forwarded-Proto: https → HSTS; tanpa header → tanpa HSTS', async () => {
    const s = await express({ TRUST_PROXY: '1' });
    try {
      const r = await s.get({ 'x-forwarded-proto': 'https' });
      assert.equal(r.headers.get('strict-transport-security'), HSTS);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(r.headers.get('x-powered-by'), null);
      assert.equal((await s.get()).headers.get('strict-transport-security'), null);
    } finally {
      await s.close();
    }
  });

  it('tanpa proxy tepercaya: X-Forwarded-Proto dari klien langsung diabaikan (localhost tidak terkunci HSTS)', async () => {
    const s = await express({});
    try {
      assert.equal((await s.get({ 'x-forwarded-proto': 'https' })).headers.get('strict-transport-security'), null);
    } finally {
      await s.close();
    }
  });

  it('TRUST_PROXY: kosong di production = 1 hop, di development = 0; angka eksplisit dipakai apa adanya', () => {
    assert.equal(loadConfig(PROD).trustProxy, 1);
    assert.equal(loadConfig({ ...PROD, TRUST_PROXY: '2' }).trustProxy, 2);
    assert.equal(loadConfig({ ...PROD, TRUST_PROXY: '0' }).trustProxy, 0);
    assert.equal(loadConfig({ JWT_SECRET: 'rahasia-uji' }).trustProxy, 0);
    assert.throws(() => loadConfig({ ...PROD, TRUST_PROXY: 'true' }), /TRUST_PROXY harus bilangan bulat/);
  });
});

describe('Di belakang reverse proxy: batas login gagal (temuan b)', () => {
  // [RNF-09] Autentikasi token — diuji: lewat proxy (IP klien dari X-Forwarded-For) percobaan ke-11 → 429
  it(`lewat proxy 1 hop: login salah ke-${LOGIN_MAX_PER_IP + 1} dari IP klien yang sama → 429 TOO_MANY_ATTEMPTS`, async () => {
    const s = await express({ ...PROD });
    try {
      const u = await s.t.register();
      const lewatProxy = { 'x-forwarded-for': '198.51.100.7', 'x-forwarded-proto': 'https' };
      for (let i = 0; i < LOGIN_MAX_PER_IP; i += 1) assert.equal((await s.login(u.email, 'salah-salah', lewatProxy)).status, 401);
      const ke11 = await s.login(u.email, 'salah-salah', lewatProxy);
      assert.equal(ke11.status, 429);
      assert.equal((await ke11.json()).error.code, 'TOO_MANY_ATTEMPTS');
    } finally {
      await s.close();
    }
  });

  it(`IP berganti tiap permintaan (proxy berlapis / X-Forwarded-For palsu) → tetap 429 paling lambat percobaan ke-${LOGIN_MAX_PER_AKUN + 1} (batas per akun)`, async () => {
    const s = await express({ ...PROD });
    try {
      const u = await s.t.register();
      let status = 0;
      let ke = 0;
      while (ke < LOGIN_MAX_PER_AKUN + 1) {
        ke += 1;
        // Klien langsung memalsukan X-Forwarded-For berbeda setiap kali (TRUST_PROXY=1 mempercayai 1 hop).
        status = (await s.login(u.email, 'salah-salah', { 'x-forwarded-for': `203.0.113.${ke}` })).status;
        if (status === 429) break;
      }
      assert.equal(status, 429);
      assert.equal(ke, LOGIN_MAX_PER_AKUN + 1, 'batas per IP tidak pernah tercapai, batas per akun yang menahan');
      // Kunci per akun juga menahan sandi benar dari IP lain sampai jendela 15 menit lewat.
      assert.equal((await s.login(u.email, u.password, { 'x-forwarded-for': '192.0.2.200' })).status, 429);
      s.t.clock.set(new Date(s.t.clock.now().getTime() + 16 * 60 * 1000).toISOString());
      assert.equal((await s.login(u.email, u.password, { 'x-forwarded-for': '192.0.2.200' })).status, 200);
    } finally {
      await s.close();
    }
  });

  it('tanpa proxy (TRUST_PROXY=0): X-Forwarded-For palsu diabaikan → ke-11 tetap 429', async () => {
    const s = await express({ TRUST_PROXY: '0' });
    try {
      const u = await s.t.register();
      let status = 0;
      for (let i = 1; i <= LOGIN_MAX_PER_IP + 1; i += 1) {
        status = (await s.login(u.email, 'salah-salah', { 'x-forwarded-for': `203.0.113.${i}` })).status;
      }
      assert.equal(status, 429);
    } finally {
      await s.close();
    }
  });

  it('sandi benar mereset kedua penghitung; kunci per akun = hash, tanpa email mentah', async () => {
    const s = await express({ ...PROD });
    try {
      const u = await s.t.register();
      const h = { 'x-forwarded-for': '198.51.100.9' };
      for (let i = 0; i < LOGIN_MAX_PER_IP - 1; i += 1) await s.login(u.email, 'salah-salah', h);
      assert.equal((await s.login(u.email, u.password, h)).status, 200);
      for (let i = 0; i < LOGIN_MAX_PER_IP; i += 1) assert.equal((await s.login(u.email, 'salah-salah', h)).status, 401);
    } finally {
      await s.close();
    }
    const k = kunciAkun('rina@contoh.id');
    assert.match(k, /^[0-9a-f]{64}$/);
    assert.ok(!k.includes('rina'));
  });
});

// White Box F13 — middleware header keamanan di app.js (V(G) = 5). Setiap `it` = satu jalur H1..H5.
describe('WB F13 middleware header keamanan app.js — jalur dasar (V(G) = 5)', () => {
  async function minta(env, path, method = 'GET', headers = {}) {
    const t = await startTestApp({ env });
    const server = createApp(t.services).listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    try {
      return await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers, redirect: 'manual' });
    } finally {
      server.close();
      await t.close();
    }
  }
  const asal = { origin: 'chrome-extension://pkkfgojmmeddfaagcajmgamghbienlhh' };

  it('H1: production https, bukan /api/ → HSTS (node 2 benar), tanpa CORS, next()', async () => {
    const r = await minta(PROD, '/');
    assert.equal(r.headers.get('strict-transport-security'), HSTS);
    assert.equal(r.headers.get('access-control-allow-origin'), null);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  });

  it('H2: development tanpa HTTPS, bukan /api/ → tanpa HSTS (node 3 salah), tanpa CORS', async () => {
    const r = await minta({}, '/');
    assert.equal(r.headers.get('strict-transport-security'), null);
    assert.equal(r.headers.get('access-control-allow-origin'), null);
  });

  it('H3: development, proxy tepercaya https, GET /api/ → HSTS (node 3 benar) + CORS, bukan OPTIONS', async () => {
    const r = await minta({ TRUST_PROXY: '1', ALLOWED_ORIGINS: asal.origin }, '/api/v1/health', 'GET', { ...asal, 'x-forwarded-proto': 'https' });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('strict-transport-security'), HSTS);
    assert.equal(r.headers.get('access-control-allow-origin'), asal.origin);
  });

  it('H4: development, OPTIONS /api/ → 204 (node 7 benar), tanpa HSTS', async () => {
    const r = await minta({ ALLOWED_ORIGINS: asal.origin }, '/api/v1/auth/login', 'OPTIONS', asal);
    assert.equal(r.status, 204);
    assert.equal(r.headers.get('strict-transport-security'), null);
  });

  it('H5: production https, GET /api/ → HSTS + CORS lalu next() (200)', async () => {
    const r = await minta(PROD, '/api/v1/health', 'GET', asal);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('strict-transport-security'), HSTS);
    assert.equal(r.headers.get('access-control-allow-origin'), asal.origin);
  });
});
