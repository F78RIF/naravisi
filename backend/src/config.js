// NaraVisi · backend/src/config.js
// Fungsi   : Membaca variabel lingkungan (.env) menjadi objek konfigurasi.
// Kebutuhan: RNF-09 (JWT_SECRET), RF-25 (Midtrans), RNF-07 (production wajib HTTPS)
// Terkait  : server.js, container.js, .env.example

import { readFileSync } from 'node:fs';
import { parseAllowedOrigins } from './http/cors.js';

function intFromEnv(env, name, fallback) {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value) || value <= 0) {
    throw new Error(`Variabel lingkungan ${name} harus bilangan bulat positif, didapat "${raw}"`);
  }
  return value;
}

/** Seperti intFromEnv, tetapi 0 diperbolehkan (0 = fitur mati). */
function intOrZeroFromEnv(env, name, fallback) {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value) || value < 0) {
    throw new Error(`Variabel lingkungan ${name} harus bilangan bulat >= 0, didapat "${raw}"`);
  }
  return value;
}

const DEV_JWT_SECRET = 'naravisi-dev-secret-ganti-di-produksi';
const DEV_ENVS = new Set(['development', 'test']);
export const APP_ENVS = ['development', 'production'];

/** Galat konfigurasi: `problems` berisi daftar variabel yang perlu diperbaiki (dicetak rapi oleh server.js). */
export class ConfigError extends Error {
  constructor(problems) {
    super(`Konfigurasi production belum lengkap:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

/**
 * TRUST_PROXY: bilangan bulat ≥ 0 = jumlah HOP proxy tepercaya (bukan `true`, yang membuat X-Forwarded-For dari klien
 * mana pun dipercaya). Kosong: production = 1 (Back4app, ngrok, nginx di depan backend), development = 0.
 */
function trustProxyFrom(raw, appEnv = 'development') {
  if (raw === undefined || String(raw).trim() === '') return appEnv === 'production' ? 1 : 0;
  const n = Number(String(raw).trim());
  if (!Number.isInteger(n) || n < 0) throw new Error(`TRUST_PROXY harus bilangan bulat ≥ 0, didapat "${raw}"`);
  return n;
}

const TRUE_RE = /^(1|true|ya|yes|on|required)$/i;
const FALSE_RE = /^(0|false|tidak|no|off)?$/i;

/**
 * TLS ke MySQL online (TiDB Cloud Serverless, Aiven, dll.). DB_SSL=true → koneksi wajib TLS ≥ 1.2 dan sertifikat server
 * diperiksa. Sertifikat CA (bila penyedia memakai CA sendiri, mis. Aiven) dari DB_SSL_CA (isi PEM; baris baru boleh ditulis
 * sebagai "\n", atau base64 dari berkas PEM) atau DB_SSL_CA_FILE (jalur berkas). Tanpa CA → daftar CA bawaan
 * Node.js (cukup untuk TiDB Cloud). Mengembalikan null bila TLS tidak dipakai.
 */
export function mysqlSslFrom(env) {
  const raw = String(env.DB_SSL ?? '').trim();
  if (FALSE_RE.test(raw)) return null;
  if (!TRUE_RE.test(raw)) throw new Error(`DB_SSL harus true atau false, didapat "${env.DB_SSL}".`);
  const rejectRaw = String(env.DB_SSL_REJECT_UNAUTHORIZED ?? '').trim();
  const ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: !/^(0|false|no|tidak)$/i.test(rejectRaw) };
  let ca = String(env.DB_SSL_CA ?? '').trim();
  if (!ca && env.DB_SSL_CA_FILE) {
    try {
      ca = readFileSync(env.DB_SSL_CA_FILE, 'utf8').trim();
    } catch (err) {
      throw new Error(`DB_SSL_CA_FILE tidak dapat dibaca (${env.DB_SSL_CA_FILE}): ${err.code || err.message}`);
    }
  }
  if (ca) {
    ca = ca.replace(/\\n/g, '\n');
    if (!ca.includes('-----BEGIN CERTIFICATE-----')) {
      const decoded = /^[A-Za-z0-9+/=\s]+$/.test(ca) ? Buffer.from(ca, 'base64').toString('utf8') : '';
      if (!decoded.includes('-----BEGIN CERTIFICATE-----')) {
        throw new Error('DB_SSL_CA bukan sertifikat PEM (harus memuat "-----BEGIN CERTIFICATE-----" atau base64-nya).');
      }
      ca = decoded.trim();
    }
    ssl.ca = ca;
  }
  return ssl;
}

/** APP_ENV=development|production; kosong → production bila NODE_ENV=production, selain itu development. */
export function appEnvFrom(env) {
  const raw = (env.APP_ENV || '').trim().toLowerCase();
  if (!raw) return env.NODE_ENV === 'production' ? 'production' : 'development';
  if (!APP_ENVS.includes(raw)) throw new Error(`APP_ENV harus "development" atau "production", didapat "${env.APP_ENV}".`);
  return raw;
}

// [RNF-07] HTTPS/TLS — production wajib PUBLIC_URL https:// dan semua kunci terisi
/**
 * Mode production dipakai orang lain lewat internet: semua kunci wajib ada, alamat publik HTTPS,
 * dan pembayaran memakai Midtrans Sandbox (tanpa halaman simulasi lokal). Semua masalah dilaporkan sekaligus.
 */
function productionProblems(env) {
  const problems = [];
  const secret = env.JWT_SECRET || '';
  if (!secret) problems.push('JWT_SECRET kosong — isi teks acak minimal 32 karakter.');
  else if (secret.length < 32) problems.push(`JWT_SECRET terlalu pendek (${secret.length} karakter) — minimal 32 karakter.`);
  const publicUrl = (env.PUBLIC_URL || '').trim();
  if (!publicUrl) problems.push('PUBLIC_URL kosong — isi alamat publik HTTPS, mis. https://nama.trycloudflare.com');
  else if (!/^https:\/\/[^/\s]+/i.test(publicUrl)) problems.push(`PUBLIC_URL harus diawali https:// (didapat "${publicUrl}").`);
  if (!parseAllowedOrigins(env.ALLOWED_ORIGINS).length) {
    problems.push('ALLOWED_ORIGINS kosong — isi origin extension, mis. chrome-extension://<ID extension>.');
  }
  if (!(env.MIDTRANS_SERVER_KEY || '').trim()) {
    problems.push('MIDTRANS_SERVER_KEY kosong — isi Server Key Sandbox dari dashboard.sandbox.midtrans.com.');
  }
  if (env.MIDTRANS_IS_PRODUCTION === 'true') {
    problems.push('MIDTRANS_IS_PRODUCTION harus false — NaraVisi memakai Midtrans Sandbox (tanpa penagihan uang sungguhan).');
  }
  // Basis data: production wajib MySQL dengan koneksi lengkap. SQLite hanya untuk pengembangan/tes.
  const driver = (env.DB_DRIVER || 'mysql').trim().toLowerCase();
  if (driver !== 'mysql') {
    problems.push(`DB_DRIVER harus mysql di production (didapat "${driver}") — SQLite hanya untuk pengembangan.`);
  }
  for (const name of ['MYSQL_HOST', 'MYSQL_USER', 'MYSQL_PASSWORD', 'MYSQL_DATABASE']) {
    if (!(env[name] || '').trim()) problems.push(`${name} kosong — isi koneksi MySQL.`);
  }
  // Akun Admin awal dibuat dari env (scripts/setup-db.js) — Dashboard Admin terbuka di internet, jadi sandi wajib kuat.
  const adminEmail = (env.ADMIN_EMAIL || '').trim();
  if (!adminEmail) problems.push('ADMIN_EMAIL kosong — isi email akun Admin awal.');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) problems.push(`ADMIN_EMAIL tidak valid (didapat "${adminEmail}").`);
  const adminPassword = env.ADMIN_PASSWORD || '';
  if (!adminPassword) problems.push('ADMIN_PASSWORD kosong — isi kata sandi Admin minimal 12 karakter.');
  else if (adminPassword.length < 12) problems.push(`ADMIN_PASSWORD terlalu pendek (${adminPassword.length} karakter) — minimal 12 karakter.`);
  return problems;
}

export function loadConfig(env = process.env) {
  const appEnv = appEnvFrom(env);
  if (appEnv === 'production') {
    const problems = productionProblems(env);
    if (problems.length) throw new ConfigError(problems);
  }

  const jwtSecret = env.JWT_SECRET || DEV_JWT_SECRET;
  // Kunci cadangan ada di repo publik, jadi hanya boleh dipakai saat pengembangan/tes.
  if (jwtSecret === DEV_JWT_SECRET && !DEV_ENVS.has(env.NODE_ENV)) {
    throw new Error('JWT_SECRET wajib diisi di .env (kosong hanya boleh bila NODE_ENV=development atau test).');
  }
  if (env.NODE_ENV === 'production' && jwtSecret.length < 32) {
    throw new Error('JWT_SECRET di produksi minimal 32 karakter.');
  }

  return {
    appEnv,
    port: intFromEnv(env, 'PORT', 3000),
    // Jumlah proxy tepercaya di depan backend (1 = nginx atau cloudflared). 0/kosong = langsung (tanpa proxy).
    trustProxy: trustProxyFrom(env.TRUST_PROXY, appEnv),
    // Origin yang boleh memanggil API dari browser (mis. chrome-extension://<ID>); kosong = localhost saja.
    allowedOrigins: parseAllowedOrigins(env.ALLOWED_ORIGINS),
    publicUrl: (env.PUBLIC_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/+$/, ''),
    aiServiceUrl: (env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, ''),
    aiTimeoutMs: intFromEnv(env, 'AI_TIMEOUT_MS', 25000),
    maxImageBytes: intFromEnv(env, 'MAX_IMAGE_BYTES', 5 * 1024 * 1024),
    // [PF-13] Cadangan AI cloud gratis — cache deskripsi per hash gambar (0 = mati); hanya teks, tanpa byte gambar
    descriptionCacheSize: intOrZeroFromEnv(env, 'DESCRIPTION_CACHE_SIZE', 300),
    descriptionCacheTtlMinutes: intFromEnv(env, 'DESCRIPTION_CACHE_TTL_MINUTES', 1440),

    jwtSecret,
    jwtExpiresDays: intFromEnv(env, 'JWT_EXPIRES_DAYS', 7),

    timeZone: env.APP_TZ || 'Asia/Makassar',
    freeDailyQuota: intFromEnv(env, 'FREE_DAILY_QUOTA', 10),
    freeHistoryDays: intFromEnv(env, 'FREE_HISTORY_DAYS', 7),

    db: {
      driver: (env.DB_DRIVER || 'mysql').toLowerCase(),
      host: env.MYSQL_HOST || '127.0.0.1',
      port: intFromEnv(env, 'MYSQL_PORT', 3306),
      user: env.MYSQL_USER || 'root',
      password: env.MYSQL_PASSWORD || '',
      database: env.MYSQL_DATABASE || 'naravisi',
      sqlitePath: env.SQLITE_PATH || './data/naravisi.sqlite',
      // TLS untuk MySQL online (DB_SSL=true). null = tanpa TLS (MySQL lokal / jaringan Docker internal).
      ssl: mysqlSslFrom(env),
      // Membuat database & tabel otomatis saat start bila belum ada (DB_AUTO_SETUP=false untuk mematikan).
      autoSetup: !/^(0|false|no|tidak)$/i.test(String(env.DB_AUTO_SETUP ?? '').trim()),
    },

    midtrans: {
      serverKey: env.MIDTRANS_SERVER_KEY || '',
      isProduction: env.MIDTRANS_IS_PRODUCTION === 'true',
    },
  };
}
