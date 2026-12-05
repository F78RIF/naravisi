// Tes deploy Vercel tanpa login Vercel: vercel.json konsisten dengan aplikasi; api/index.js dijalankan lewat peniru
// platform (scripts/vercel-lokal.mjs) dengan VERCEL=1; state serverless (batas login, cache deskripsi) dibagi antar
// DUA instance fungsi yang memakai basis data yang sama; skema tidak dibuat saat cold start; batas body 4 MB.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createHandler } from '../api/index.js';
import { HSTS } from '../src/app.js';
import { HTML_SECURITY_HEADERS } from '../src/http/routes.js';
import { createVercelLokal, polaKeRegex } from '../scripts/vercel-lokal.mjs';
import { startGeminiTiruan } from './support/geminiTiruan.js';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERCEL_JSON = JSON.parse(readFileSync(path.join(BACKEND, 'vercel.json'), 'utf8'));
const GAMBAR = readFileSync(path.join(BACKEND, '../ai-service/eval/data/images/img-0001.jpg')).toString('base64');
const EXT_ZIP = 'chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme';
const EXT_TOKO = 'chrome-extension://hnkmbjadckjfebebneacogbgeldiffkn';
const KUNCI_UJI = ['kunci', 'tiruan', 'vercel'].join('-'); // bukan kunci asli; Gemini tiruan menerima apa saja

async function nyalakan(handler) {
  const server = createVercelLokal({ handler });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}
async function panggil(base, method, p, { body, token, headers = {} } = {}) {
  const r = await fetch(`${base}${p}`, {
    method, redirect: 'manual',
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const teks = await r.text();
  let data = null;
  try {
    data = JSON.parse(teks);
  } catch { /* bukan JSON */ }
  return { status: r.status, headers: r.headers, data, teks };
}

describe('vercel.json', () => {
  it('rewrite mengirim /api/v1/*, / dan /pay/* ke fungsi; /admin/* tetap statis; fungsi & berkas SQL ada', () => {
    const fungsi = (p) => VERCEL_JSON.rewrites.some((r) => polaKeRegex(r.source).test(p));
    for (const p of ['/', '/api/v1/health', '/api/v1/payments/notification', '/pay/finish', '/privasi']) assert.ok(fungsi(p), p);
    for (const p of ['/admin/', '/admin/admin.js']) assert.equal(fungsi(p), false, p);
    assert.deepEqual(VERCEL_JSON.rewrites.map((r) => r.destination), ['/api/index']);
    assert.deepEqual(Object.keys(VERCEL_JSON.functions), ['api/index.js']);
    assert.equal(VERCEL_JSON.functions['api/index.js'].includeFiles, 'src/db/*.sql');
    assert.ok(VERCEL_JSON.functions['api/index.js'].maxDuration <= 60, 'Hobby: maksimal 60 detik');
    assert.equal(VERCEL_JSON.outputDirectory, 'public');
    assert.equal(JSON.stringify(VERCEL_JSON).toLowerCase().includes('blip'), false);
  });

  it('header /admin/* sama dengan HTML_SECURITY_HEADERS aplikasi + HSTS', () => {
    const h = Object.fromEntries(VERCEL_JSON.headers.find((x) => x.source === '/admin/(.*)').headers.map((x) => [x.key, x.value]));
    for (const [k, v] of Object.entries(HTML_SECURITY_HEADERS)) assert.equal(h[k], v, k);
    assert.equal(h['Strict-Transport-Security'], HSTS);
    assert.equal(h['X-Content-Type-Options'], 'nosniff');
  });
});

describe('api/index.js di peniru Vercel (VERCEL=1, SQLite berkas)', () => {
  let dir;
  let dbFile;
  let gemini;
  let a;
  let b;
  const env = () => ({
    NODE_ENV: 'test', VERCEL: '1', DB_DRIVER: 'sqlite', SQLITE_PATH: dbFile,
    GEMINI_API_KEY: KUNCI_UJI, GEMINI_MODELS: 'model-a', GEMINI_BASE_URL: gemini.base, CAPTION_CHAIN: 'gemini',
    ALLOWED_ORIGINS: `${EXT_ZIP},${EXT_TOKO}`, DESCRIPTION_CACHE_SIZE: '50',
  });

  before(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'naravisi-vercel-'));
    dbFile = path.join(dir, 'vercel.sqlite');
    gemini = await startGeminiTiruan();
  });
  after(async () => {
    for (const s of [a, b]) if (s) await new Promise((r) => s.server.close(r));
    await gemini.close();
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch { /* berkas SQLite masih terbuka di Windows */ }
  });

  it('skema belum dimigrasi → 503 DB_BELUM_DIMIGRASI dan cold start TIDAK membuat tabel', async () => {
    const s = await nyalakan(createHandler(env()));
    const r = await panggil(s.base, 'GET', '/api/v1/health');
    await new Promise((res) => s.server.close(res));
    assert.equal(r.status, 503);
    assert.equal(r.data.error.code, 'DB_BELUM_DIMIGRASI');
    assert.match(r.data.error.message, /npm run db:migrate/);
    const raw = new DatabaseSync(dbFile);
    const tabel = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
    raw.close();
    assert.deepEqual(tabel, []);
  });

  it('konfigurasi production tidak lengkap → 503 tanpa nama/nilai variabel di respons', async () => {
    const s = await nyalakan(createHandler({ ...env(), NODE_ENV: 'production', JWT_SECRET: 'pendek' }));
    const r = await panggil(s.base, 'GET', '/api/v1/health');
    await new Promise((res) => s.server.close(res));
    assert.equal(r.status, 503);
    assert.equal(r.data.error.code, 'KONFIGURASI_BELUM_LENGKAP');
    assert.equal(/JWT_SECRET|pendek/.test(r.teks) || r.teks.includes(KUNCI_UJI), false);
  });

  it('galat lain saat cold start → 503 SERVER_BELUM_SIAP tanpa detail; permintaan berikutnya mencoba membangun ulang', async () => {
    // Folder induk berkas SQLite adalah BERKAS biasa → mkdir gagal (galat umum, bukan skema/konfigurasi).
    const penghalang = path.join(dir, 'penghalang');
    writeFileSync(penghalang, 'bukan folder');
    const s = await nyalakan(createHandler({ ...env(), SQLITE_PATH: path.join(penghalang, 'db.sqlite') }));
    try {
      const r1 = await panggil(s.base, 'GET', '/api/v1/health');
      assert.equal(r1.status, 503);
      assert.equal(r1.data.error.code, 'SERVER_BELUM_SIAP');
      assert.equal(r1.teks.includes('penghalang'), false, 'path/pesan galat tidak dikirim ke klien');
      assert.equal(r1.headers.get('cache-control'), 'no-store');
      // Penyebab dihapus → instance yang sama membangun ulang (Promise gagal tidak disimpan): kini DB kosong.
      rmSync(penghalang);
      const r2 = await panggil(s.base, 'GET', '/api/v1/health');
      assert.equal(r2.status, 503);
      assert.equal(r2.data.error.code, 'DB_BELUM_DIMIGRASI');
    } finally {
      await new Promise((res) => s.server.close(res));
    }
  });

  it('npm run db:migrate (sekali) → dua instance fungsi siap; /health mode direct + HSTS + CORS kedua ID', async () => {
    const m = spawnSync(process.execPath, ['scripts/migrate-db.js'], {
      cwd: BACKEND, encoding: 'utf8', env: { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, DB_DRIVER: 'sqlite', SQLITE_PATH: dbFile },
    });
    assert.equal(m.status, 0, m.stderr);
    assert.match(m.stdout, /Skema versi 3/);
    a = await nyalakan(createHandler(env()));
    b = await nyalakan(createHandler(env()));
    const h = await panggil(a.base, 'GET', '/api/v1/health', { headers: { origin: EXT_TOKO } });
    assert.equal(h.status, 200);
    assert.equal(h.data.ai.mode, 'direct');
    assert.equal(h.data.ai.blip, false);
    assert.equal(h.data.cache.penyimpanan, 'db');
    assert.equal(h.headers.get('strict-transport-security'), HSTS); // x-forwarded-proto https + TRUST_PROXY 1
    assert.equal(h.headers.get('access-control-allow-origin'), EXT_TOKO);
    const z = await panggil(b.base, 'GET', '/api/v1/health', { headers: { origin: EXT_ZIP } });
    assert.equal(z.headers.get('access-control-allow-origin'), EXT_ZIP);
    const asing = await panggil(b.base, 'GET', '/api/v1/health', { headers: { origin: 'https://situs-asing.example' } });
    assert.equal(asing.headers.get('access-control-allow-origin'), null);
  });

  it('/admin → /admin/ statis dengan header keamanan; / tetap dijawab aplikasi', async () => {
    const r = await panggil(a.base, 'GET', '/admin');
    assert.equal(r.status, 307);
    assert.equal(r.headers.get('location'), '/admin/');
    const adm = await panggil(a.base, 'GET', '/admin/');
    assert.equal(adm.status, 200);
    assert.match(adm.teks, /<html/i);
    assert.equal(adm.headers.get('x-frame-options'), 'DENY');
    const root = await panggil(a.base, 'GET', '/');
    assert.notEqual(root.status, 404);
  });

  it('deskripsi lewat Gemini tiruan; gambar sama di INSTANCE LAIN → cache DB (Gemini dipanggil sekali)', async () => {
    const reg = await panggil(a.base, 'POST', '/api/v1/auth/register', { body: { nama: 'Uji Vercel', email: 'vercel@uji.id', kata_sandi: 'sandi-vercel-123' } });
    assert.equal(reg.status, 201);
    const body = { image_base64: GAMBAR, page_url: 'https://contoh.id/', lang: 'id' };
    const d1 = await panggil(a.base, 'POST', '/api/v1/descriptions', { body, token: reg.data.token });
    assert.equal(d1.status, 201, d1.teks);
    assert.equal(d1.data.provider, 'gemini');
    const d2 = await panggil(b.base, 'POST', '/api/v1/descriptions', { body, token: reg.data.token });
    assert.equal(d2.status, 201, d2.teks);
    assert.equal(d2.data.text, d1.data.text);
    assert.equal(gemini.calls.length, 1);
    assert.equal(gemini.calls[0].mime, 'image/jpeg');
  });

  it('batas login gagal dibagi antar instance: 10 gagal berselang-seling A/B → percobaan ke-11 ditolak 429', async () => {
    let r;
    for (let i = 1; i <= 11; i += 1) {
      r = await panggil(i % 2 ? a.base : b.base, 'POST', '/api/v1/auth/login', { body: { email: 'vercel@uji.id', kata_sandi: 'salah-salah-salah' } });
      if (i <= 10) assert.equal(r.status, 401, `percobaan ${i}`);
    }
    assert.equal(r.status, 429);
    assert.equal(r.data.error.code, 'TOO_MANY_ATTEMPTS');
  });

  it('body > 4 MB → 413 IMAGE_TOO_LARGE dari aplikasi; > 4,5 MB → ditolak platform', async () => {
    const besar = JSON.stringify({ image_base64: 'A'.repeat(4 * 1024 * 1024 + 10), lang: 'id' });
    const r = await panggil(a.base, 'POST', '/api/v1/descriptions', { body: besar });
    assert.equal(r.status, 413);
    assert.equal(r.data.error.code, 'IMAGE_TOO_LARGE');
    assert.match(r.data.error.message, /4 MB/);
    const terlalu = await panggil(a.base, 'POST', '/api/v1/descriptions', { body: 'A'.repeat(4_600_000) });
    assert.equal(terlalu.status, 413);
    assert.match(terlalu.teks, /FUNCTION_PAYLOAD_TOO_LARGE/);
  });
});
