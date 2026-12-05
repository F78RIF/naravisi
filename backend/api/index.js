// NaraVisi · backend/api/index.js
// Fungsi   : Titik masuk Vercel Function (Node.js). Semua rute (/api/v1/*, /, /pay/*) diteruskan ke aplikasi Express
//            yang sama dengan server biasa (src/app.js) lewat rewrite di backend/vercel.json; /admin/* disajikan
//            statis oleh Vercel dari backend/public dengan header keamanan yang sama.
//            Aplikasi + pool MySQL kecil dibuat SEKALI per instance dan dipakai ulang antar-invokasi. Saat cold start
//            TIDAK ada CREATE/ALTER: skema dibuat dengan `npm run db:migrate` (sekali, dari komputer pemilik proyek).
//            Konfigurasi/skema belum siap → 503 JSON yang jelas (rincian hanya di log Vercel, tanpa nilai rahasia).
// Kebutuhan: deploy Vercel (serverless), RNF-07, RNF-12
// Terkait  : vercel.json, src/app.js, src/config.js (isServerless, aiModeFrom), src/services/aiFactory.js,
//            src/db/migrate.js (assertSchemaReady), scripts/migrate-db.js, docs/DEPLOY_VERCEL.md

import { createApp } from '../src/app.js';
import { ConfigError, loadConfig } from '../src/config.js';
import { createServices } from '../src/container.js';
import { createDb } from '../src/db/index.js';
import { SchemaNotReadyError } from '../src/db/migrate.js';
import { createAiFor } from '../src/services/aiFactory.js';

async function bangun(env) {
  let config;
  try {
    config = loadConfig(env);
  } catch (err) {
    // Semua galat loadConfig adalah masalah variabel lingkungan (kosong / format salah).
    throw err instanceof ConfigError ? err : new ConfigError([err.message]);
  }
  const db = await createDb(config.db); // serverless: pool kecil + pemeriksaan versi skema (hanya-baca)
  const aiClient = createAiFor({ config, db });
  return createApp(createServices({ db, config, aiClient }));
}

function galatAwal(err) {
  if (err instanceof SchemaNotReadyError) {
    return { code: 'DB_BELUM_DIMIGRASI', message: 'Basis data belum disiapkan. Pemilik server perlu menjalankan npm run db:migrate.' };
  }
  if (err instanceof ConfigError) {
    return { code: 'KONFIGURASI_BELUM_LENGKAP', message: 'Konfigurasi server belum lengkap. Pemilik server: lihat log Vercel (Environment Variables).' };
  }
  return { code: 'SERVER_BELUM_SIAP', message: 'Server NaraVisi belum siap. Coba lagi sebentar.' };
}

/** Handler untuk `env` tertentu (tes memakai env sendiri; Vercel memakai process.env). */
export function createHandler(env = process.env) {
  let aplikasi = null; // Promise<Express app>, dipakai ulang selama instance hidup
  return async function handler(req, res) {
    aplikasi ??= bangun(env).catch((err) => {
      aplikasi = null; // dicoba lagi pada permintaan berikutnya (mis. setelah db:migrate dijalankan)
      throw err;
    });
    let app;
    try {
      app = await aplikasi;
    } catch (err) {
      // Pesan ConfigError hanya berisi nama variabel & aturan; tetap hanya dicatat di log, tidak dikirim ke klien.
      console.error(`NaraVisi belum siap: ${err.name}: ${err.message}`);
      res.statusCode = 503;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('x-content-type-options', 'nosniff');
      res.setHeader('cache-control', 'no-store');
      res.end(JSON.stringify({ error: galatAwal(err) }));
      return;
    }
    app(req, res);
  };
}

export default createHandler();
