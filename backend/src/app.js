// NaraVisi · backend/src/app.js
// Fungsi   : Adaptor Express: CORS, batas ukuran body, tabel rute, berkas statis Admin.
// Kebutuhan: semua RF (lewat routes.js)
// Terkait  : http/routes.js, http/dispatch.js, http/cors.js

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { corsHeaders } from './http/cors.js';
import { dispatch, errorResult } from './http/dispatch.js';
import { bodyTooLarge, buildRoutes, HTML_SECURITY_HEADERS, LARGE_BODY_PATHS, SMALL_BODY_LIMIT } from './http/routes.js';

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

function send(res, out) {
  res.status(out.status);
  if (out.html !== undefined) return res.set(HTML_SECURITY_HEADERS).type('html').send(out.html);
  return res.json(out.body);
}

/** max-age 180 hari (≥ 15552000 dtk) + subdomain dari host server. */
export const HSTS = 'max-age=15552000; includeSubDomains';

/** Aplikasi Express 5 (SRS 2.4). Semua rute berasal dari http/routes.js. */
export function createApp(services) {
  const { config } = services;
  const app = express();
  app.disable('x-powered-by');
  // [RNF-09] Autentikasi token — di belakang proxy (nginx / cloudflared), IP asli diambil dari X-Forwarded-For
  // agar batas login gagal tetap per (email, IP pengguna), bukan per IP proxy yang sama untuk semua orang.
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  // [RNF-07] HTTPS/TLS — production dengan PUBLIC_URL https:// SELALU mengirim HSTS. Tidak bergantung pada
  // X-Forwarded-Proto, karena proxy berlapis (uji Back4app 1 Des 2026) bisa meneruskan "http" dari hop dalam.
  const hstsSelalu = config.appEnv === 'production' && /^https:\/\//i.test(config.publicUrl || '');
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    // [RNF-07] HTTPS/TLS — selain itu HSTS dikirim bila permintaan HTTPS menurut Express: koneksi TLS langsung, atau
    // X-Forwarded-Proto: https dari proxy TEPERCAYA (TRUST_PROXY). Header dari klien langsung diabaikan.
    // http://localhost (pengembangan) tidak mendapat HSTS agar browser tidak terkunci ke https.
    if (hstsSelalu || req.secure) res.set('Strict-Transport-Security', HSTS);
    if (req.path.startsWith('/api/')) {
      // Hanya origin dari ALLOWED_ORIGINS (bukan '*'); lihat http/cors.js.
      res.set(corsHeaders(req.get('origin'), config.allowedOrigins));
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    next();
  });

  // Hanya /descriptions yang boleh mengirim body besar (gambar base64, maks. 4 MiB = batas aman di bawah ±4,5 MB Vercel);
  // rute lain 32 KB (hasil evaluasi E-02).
  const bigJson = express.json({ limit: config.maxBodyBytes });
  const smallJson = express.json({ limit: SMALL_BODY_LIMIT });
  app.use((req, res, next) => (LARGE_BODY_PATHS.has(req.path) ? bigJson : smallJson)(req, res, next));
  app.use(express.urlencoded({ extended: false, limit: '16kb' }));

  for (const route of buildRoutes(services)) {
    app[route.method.toLowerCase()](route.path, async (req, res) => {
      const out = await dispatch(
        route,
        { params: req.params, query: req.query, body: req.body ?? {}, headers: req.headers, ip: req.ip },
        services,
      );
      send(res, out);
    });
  }

  // Dashboard Admin (RF-21, RF-22, RF-27..30) — halaman statis yang memanggil REST API.
  app.get('/admin', (req, res) => res.redirect('/admin/'));
  app.use(
    '/admin',
    express.static(path.join(publicDir, 'admin'), {
      index: 'index.html',
      setHeaders: (res) => res.set(HTML_SECURITY_HEADERS),
    }),
  );

  app.use((req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' } });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.too.large') {
      // Sisa body dibuang dulu, baru dijawab: klien yang masih mengunggah menerima 413, bukan ECONNRESET.
      const jawab = () => res.status(413).set('connection', 'close').json({ error: bodyTooLarge(req.path) });
      if (req.complete || req.readableEnded) return jawab();
      req.once('end', jawab).once('error', jawab).resume();
      return undefined;
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Badan permintaan bukan JSON yang valid.' } });
    }
    return send(res, errorResult(err));
  });

  return app;
}
