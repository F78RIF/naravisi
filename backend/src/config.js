// NaraVisi · backend/src/config.js
// Fungsi   : Membaca variabel lingkungan (.env) menjadi objek konfigurasi.
// Kebutuhan: RNF-09 (JWT_SECRET), RF-25 (Midtrans), RNF-07 (production wajib HTTPS), deploy Vercel (serverless)
// Terkait  : server.js, container.js, .env.example, api/index.js (Vercel), docs/DEPLOY_VERCEL.md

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

/** Batas body POST /descriptions (byte). Vercel menolak body > ±4,5 MB sebelum kode berjalan; server menolak lebih awal
 *  (4 MiB) dengan pesan berbahasa Indonesia. */
export const MAX_BODY_BYTES = 4 * 1024 * 1024;
/** Batas byte gambar: base64 3.000.000 byte = 4.000.000 karakter + JSON (URL, petunjuk) < MAX_BODY_BYTES. */
export const MAX_IMAGE_BYTES_LIMIT = 3_000_000;
/** Mode AI: 'service' = layanan FastAPI (AI_SERVICE_URL, lokal/ngrok/HF Space); 'direct' = rantai Gemini → OpenRouter
 *  dipanggil langsung dari Node (Vercel, tanpa fungsi Python & tanpa BLIP). */
export const AI_MODES = ['service', 'direct'];
const CHAIN_DIRECT = ['gemini', 'openrouter', 'hf'];

/** Berjalan sebagai fungsi serverless (Vercel menyetel VERCEL=1)? NARAVISI_SERVERLESS=true untuk meniru secara lokal. */
export function isServerless(env) {
  return TRUE_RE.test(String(env.NARAVISI_SERVERLESS ?? '').trim()) || TRUE_RE.test(String(env.VERCEL ?? '').trim());
}

/** AI_MODE=direct|langsung|service; kosong → direct bila serverless tanpa AI_SERVICE_URL, selain itu service. */
export function aiModeFrom(env) {
  const raw = String(env.AI_MODE ?? '').trim().toLowerCase();
  if (!raw) return isServerless(env) && !String(env.AI_SERVICE_URL ?? '').trim() ? 'direct' : 'service';
  if (raw === 'langsung' || raw === 'direct') return 'direct';
  if (raw === 'service' || raw === 'layanan') return 'service';
  throw new Error(`AI_MODE harus "direct" (langsung) atau "service", didapat "${env.AI_MODE}".`);
}

/** "gemini, openrouter" → ['gemini','openrouter']; mode direct hanya mengenal provider cloud (BLIP tidak ada di Vercel). */
export function directChainFrom(raw) {
  const names = String(raw ?? '').split(',').map((n) => n.trim().toLowerCase()).filter(Boolean);
  if (!names.length) return ['gemini', 'openrouter', 'hf'];
  const salah = names.filter((n) => !CHAIN_DIRECT.includes(n));
  if (salah.length) {
    throw new Error(`CAPTION_CHAIN mode direct hanya boleh berisi ${CHAIN_DIRECT.join(', ')} (didapat "${salah.join(', ')}"; ` +
      'BLIP tidak tersedia di Vercel).');
  }
  return [...new Set(names)];
}

/** "gemini-3.5-flash-lite, models/gemma-4-31b-it" → urutan model Gemini (sama dengan ai-service/app/config.py). */
export function geminiModelsFrom(env) {
  const list = String(env.GEMINI_MODELS ?? '').split(',').map((m) => m.trim().replace(/^models\//, '')).filter(Boolean);
  if (list.length) return [...new Set(list)];
  const one = String(env.GEMINI_MODEL ?? '').trim().replace(/^models\//, '');
  return one ? [one] : [];
}

/** Alamat publik: PUBLIC_URL, atau domain produksi Vercel (VERCEL_PROJECT_PRODUCTION_URL, disetel Vercel otomatis). */
export function publicUrlFrom(env) {
  const explicit = String(env.PUBLIC_URL ?? '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercel = String(env.VERCEL_PROJECT_PRODUCTION_URL ?? '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (vercel && isServerless(env)) return `https://${vercel}`;
  return `http://localhost:${env.PORT || 3000}`;
}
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
 * mana pun dipercaya). Kosong: production = 1 (Vercel, ngrok, nginx di depan backend), serverless (Vercel) = 1,
 * development = 0. Proxy Vercel MENIMPA X-Forwarded-For dengan IP klien asli, jadi 1 hop = IP yang benar.
 */
function trustProxyFrom(raw, appEnv = 'development', serverless = false) {
  if (raw === undefined || String(raw).trim() === '') return appEnv === 'production' || serverless ? 1 : 0;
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

function cacheStoreFrom(raw) {
  const v = String(raw ?? '').trim().toLowerCase() || 'db';
  if (v === 'db' || v === 'memori' || v === 'memory') return v === 'memory' ? 'memori' : v;
  throw new Error(`DESCRIPTION_CACHE_STORE harus "db" atau "memori", didapat "${raw}".`);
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
  const publicUrl = (env.PUBLIC_URL || '').trim() || (isServerless(env) && env.VERCEL_PROJECT_PRODUCTION_URL ? publicUrlFrom(env) : '');
  if (!publicUrl) problems.push('PUBLIC_URL kosong — isi alamat publik HTTPS, mis. https://<proyek>.vercel.app');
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
  // Mode AI direct (Vercel): rantai Gemini → OpenRouter dijalankan di Node, jadi kuncinya dibaca backend.
  let mode;
  try {
    mode = aiModeFrom(env);
  } catch (err) {
    problems.push(err.message);
  }
  if (mode === 'direct') {
    if (!(env.GEMINI_API_KEY || '').trim()) problems.push('GEMINI_API_KEY kosong — mode AI direct (Vercel) memanggil Gemini langsung dari backend.');
    if (!geminiModelsFrom(env).length) problems.push('GEMINI_MODELS dan GEMINI_MODEL kosong — isi model Flash/Flash-Lite gratis, mis. gemini-2.5-flash-lite.');
    try {
      const chain = directChainFrom(env.CAPTION_CHAIN);
      if (chain[0] !== 'gemini') problems.push(`CAPTION_CHAIN harus diawali gemini di production (didapat "${chain.join(',')}").`);
    } catch (err) {
      problems.push(err.message);
    }
  }
  return problems;
}

/** Hanya koneksi basis data (dipakai `npm run db:migrate` / `db:penguji` tanpa syarat production lainnya). */
export function dbConfigFrom(env = process.env) {
  const serverless = isServerless(env);
  const migrateRaw = String(env.DB_MIGRATE_ON_START ?? '').trim();
  return {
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
    // Serverless (Vercel): TIDAK pernah — skema dibuat sekali lewat `npm run db:migrate`, bukan di setiap cold start.
    autoSetup: !serverless && !/^(0|false|no|tidak)$/i.test(String(env.DB_AUTO_SETUP ?? '').trim()),
    // Migrasi (tambah kolom/tabel) saat start: bawaan ya untuk server biasa, tidak untuk serverless.
    migrateOnStart: migrateRaw ? !/^(0|false|no|tidak)$/i.test(migrateRaw) : !serverless,
    // Pool kecil di serverless: setiap instance fungsi punya pool sendiri; TiDB Starter membatasi koneksi.
    poolSize: intFromEnv(env, 'DB_POOL_SIZE', serverless ? 3 : 10),
  };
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
    trustProxy: trustProxyFrom(env.TRUST_PROXY, appEnv, isServerless(env)),
    // Origin yang boleh memanggil API dari browser (mis. chrome-extension://<ID>); kosong = localhost saja.
    allowedOrigins: parseAllowedOrigins(env.ALLOWED_ORIGINS),
    publicUrl: publicUrlFrom(env),
    serverless: isServerless(env),
    aiMode: aiModeFrom(env),
    aiServiceUrl: (env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, ''),
    aiTimeoutMs: intFromEnv(env, 'AI_TIMEOUT_MS', 25000),
    // Gambar maks. 3.000.000 byte & body maks. 4 MiB (batas Vercel ±4,5 MB). Nilai lebih besar di .env dipangkas.
    maxImageBytes: Math.min(intFromEnv(env, 'MAX_IMAGE_BYTES', MAX_IMAGE_BYTES_LIMIT), MAX_IMAGE_BYTES_LIMIT),
    maxBodyBytes: MAX_BODY_BYTES,
    // [PF-13] Cadangan AI cloud gratis — cache deskripsi per hash gambar (0 = mati); hanya teks, tanpa byte gambar.
    // 'db' (bawaan) = tabel cache_deskripsi, dipakai bersama semua instance serverless; 'memori' = per proses.
    descriptionCacheSize: intOrZeroFromEnv(env, 'DESCRIPTION_CACHE_SIZE', 300),
    descriptionCacheTtlMinutes: intFromEnv(env, 'DESCRIPTION_CACHE_TTL_MINUTES', 1440),
    descriptionCacheStore: cacheStoreFrom(env.DESCRIPTION_CACHE_STORE),

    // Mode AI direct (Vercel): rantai Gemini → OpenRouter → Hugging Face dari Node. Kunci tidak pernah dicetak.
    ai: {
      chain: directChainFrom(env.CAPTION_CHAIN),
      geminiApiKey: String(env.GEMINI_API_KEY ?? '').trim(),
      geminiModels: geminiModelsFrom(env),
      geminiTimeoutMs: Math.round(Number(env.GEMINI_TIMEOUT_SECONDS || 15) * 1000),
      geminiMaxOutputTokens: intFromEnv(env, 'GEMINI_MAX_OUTPUT_TOKENS', 4096),
      geminiThinkingBudget: env.GEMINI_THINKING_BUDGET === undefined || String(env.GEMINI_THINKING_BUDGET).trim() === ''
        ? null : Number.parseInt(env.GEMINI_THINKING_BUDGET, 10),
      openrouterApiKey: String(env.OPENROUTER_API_KEY ?? '').trim(),
      openrouterModel: String(env.OPENROUTER_MODEL ?? '').trim(),
      hfToken: String(env.HF_TOKEN ?? '').trim(),
      hfModel: String(env.HF_MODEL ?? '').trim(),
      cloudTimeoutMs: Math.round(Number(env.CLOUD_TIMEOUT_SECONDS || 20) * 1000),
      // Alamat API penyedia (bawaan: alamat resmi). Diganti hanya untuk uji lokal dengan penyedia tiruan.
      geminiBaseUrl: String(env.GEMINI_BASE_URL ?? '').trim() || null,
      openrouterBaseUrl: String(env.OPENROUTER_BASE_URL ?? '').trim() || null,
      hfBaseUrl: String(env.HF_BASE_URL ?? '').trim() || null,
    },

    jwtSecret,
    jwtExpiresDays: intFromEnv(env, 'JWT_EXPIRES_DAYS', 7),

    timeZone: env.APP_TZ || 'Asia/Makassar',
    freeDailyQuota: intFromEnv(env, 'FREE_DAILY_QUOTA', 10),
    freeHistoryDays: intFromEnv(env, 'FREE_HISTORY_DAYS', 7),

    db: dbConfigFrom(env),

    midtrans: {
      serverKey: env.MIDTRANS_SERVER_KEY || '',
      isProduction: env.MIDTRANS_IS_PRODUCTION === 'true',
    },
  };
}
