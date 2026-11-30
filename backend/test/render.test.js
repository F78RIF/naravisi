// Deploy Render (jalur utama): render.yaml (Blueprint), hemat memori image, PORT dari Render.
// Rahasia TIDAK boleh ada di render.yaml: semua variabel selain nilai tetap harus `sync: false`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const baca = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const blueprint = baca('render.yaml');
const dockerfile = baca('deploy/huggingface/Dockerfile');
const startSh = baca('deploy/huggingface/start.sh');

/** Pengurai mini untuk daftar envVars di render.yaml: [{ key, value?, sync? }]. */
function envVars(yaml) {
  const out = [];
  let cur = null;
  for (const raw of yaml.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, '');
    let m;
    if ((m = /^\s*-\s*key:\s*(\S+)\s*$/.exec(line))) out.push((cur = { key: m[1] }));
    else if (cur && (m = /^\s+value:\s*(.+?)\s*$/.exec(line))) cur.value = m[1].replace(/^"(.*)"$/, '$1');
    else if (cur && (m = /^\s+sync:\s*(\S+)\s*$/.exec(line))) cur.sync = m[1];
  }
  return out;
}
/** ENV di Dockerfile (tahap akhir): KEY=nilai. */
function dockerEnv(text) {
  const blok = text.slice(text.indexOf('ENV APP_ENV='));
  const env = {};
  for (const m of blok.slice(0, blok.indexOf('\n\n')).matchAll(/([A-Z_]+)=("[^"]*"|\S+)/g)) env[m[1]] = m[2].replace(/^"|"$/g, '');
  return env;
}

describe('Deploy Render: render.yaml (Blueprint)', () => {
  const vars = envVars(blueprint);
  const byKey = Object.fromEntries(vars.map((v) => [v.key, v]));

  it('satu web service Docker gratis dari akar repo, health check /api/v1/health', () => {
    assert.equal((blueprint.match(/^\s+- type: web$/gm) ?? []).length, 1);
    assert.match(blueprint, /^\s+runtime: docker$/m);
    assert.match(blueprint, /^\s+plan: free\b/m);
    assert.match(blueprint, /^\s+dockerfilePath: \.\/deploy\/huggingface\/Dockerfile$/m);
    assert.match(blueprint, /^\s+dockerContext: \.$/m);
    assert.match(blueprint, /^\s+healthCheckPath: \/api\/v1\/health$/m);
  });

  it('nilai tetap: NODE_ENV=production, ENABLE_BLIP_FALLBACK=false, Midtrans tetap Sandbox', () => {
    assert.equal(byKey.NODE_ENV?.value, 'production');
    assert.equal(byKey.ENABLE_BLIP_FALLBACK?.value, 'false');
    assert.equal(byKey.MIDTRANS_IS_PRODUCTION?.value, 'false');
  });

  it('variabel lain semuanya sync: false (diisi di dashboard), tanpa nilai rahasia di repo', () => {
    const tetap = new Set(['NODE_ENV', 'ENABLE_BLIP_FALLBACK', 'MIDTRANS_IS_PRODUCTION']);
    for (const v of vars.filter((x) => !tetap.has(x.key))) {
      assert.equal(v.sync, 'false', v.key);
      assert.equal(v.value, undefined, v.key);
    }
    for (const wajib of ['JWT_SECRET', 'MYSQL_HOST', 'MYSQL_PORT', 'MYSQL_USER', 'MYSQL_PASSWORD', 'MYSQL_DATABASE', 'ADMIN_EMAIL',
      'ADMIN_PASSWORD', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'MIDTRANS_SERVER_KEY', 'ALLOWED_ORIGINS']) {
      assert.ok(byKey[wajib], `${wajib} ada di render.yaml`);
    }
    assert.equal(byKey.PORT, undefined, 'PORT diisi Render sendiri');
  });

  it('env render.yaml + ENV image + PORT & alamat dari Render → konfigurasi production sah, backend di PORT Render', () => {
    const env = { ...dockerEnv(dockerfile), PORT: '10000' }; // Render mengisi PORT (bawaan 10000), menimpa ENV image
    for (const v of vars) env[v.key] = v.value ?? 'isi-uji';
    Object.assign(env, {
      JWT_SECRET: 'x'.repeat(40), MYSQL_PORT: '4000', ADMIN_EMAIL: 'admin@contoh.id', ADMIN_PASSWORD: 'sandi-uji-panjang-12',
      ALLOWED_ORIGINS: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop',
      PUBLIC_URL: 'https://naravisi.onrender.com', // start.sh: diambil dari RENDER_EXTERNAL_URL
    });
    const c = loadConfig(env);
    assert.equal(c.port, 10000);
    assert.equal(c.db.port, 4000);
    assert.ok(c.db.ssl, 'TLS ke TiDB aktif (DB_SSL=true dari image)');
    assert.equal(c.publicUrl, 'https://naravisi.onrender.com');
  });
});

describe('Deploy Render: hemat memori (512 MB)', () => {
  it('image: NODE_OPTIONS membatasi heap V8, MALLOC_ARENA_MAX=2, BLIP mati bawaan', () => {
    const env = dockerEnv(dockerfile);
    assert.match(env.NODE_OPTIONS ?? '', /--max-old-space-size=(\d+)/);
    assert.ok(Number(/--max-old-space-size=(\d+)/.exec(env.NODE_OPTIONS)[1]) <= 256);
    assert.equal(env.MALLOC_ARENA_MAX, '2');
    assert.match(dockerfile, /^ARG ENABLE_BLIP_FALLBACK=false$/m);
  });

  it('start.sh: uvicorn satu worker di 127.0.0.1 (tidak terbuka ke internet); PUBLIC_URL dari RENDER_EXTERNAL_URL', () => {
    assert.match(startSh, /uvicorn app\.main:app --host 127\.0\.0\.1 --port 8000 --workers 1\b/);
    assert.match(startSh, /PUBLIC_URL="\$\{RENDER_EXTERNAL_URL\}"/);
  });
});
