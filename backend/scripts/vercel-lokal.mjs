// NaraVisi · backend/scripts/vercel-lokal.mjs
// Fungsi   : Pengganti `vercel dev` untuk uji lokal TANPA login Vercel: menjalankan backend persis seperti di Vercel
//            menurut backend/vercel.json — redirect, berkas statis outputDirectory (public/) dengan header dari "headers",
//            rewrite ke fungsi api/index.js (handler yang sama yang dijalankan Vercel), batas body ±4,5 MB Vercel
//            (413 FUNCTION_PAYLOAD_TOO_LARGE), header proxy x-forwarded-for / x-forwarded-proto: https / x-vercel-id,
//            dan VERCEL=1 (mode serverless: pool kecil, tanpa migrasi saat start, AI mode direct).
//            Opsi --gemini-tiruan menyalakan Gemini tiruan lokal (tanpa kunci, tanpa kuota, tanpa mengirim gambar ke luar).
// Pemakaian: cd backend
//            npm run vercel:lokal -- --env .env.vercel-lokal [--port 3005] [--gemini-tiruan]
//            lalu: node ../scripts/uji-asap-server.mjs --url http://127.0.0.1:3005
// Terkait  : vercel.json, api/index.js, test/support/geminiTiruan.js, test/vercel.test.js, docs/DEPLOY_VERCEL.md

import { readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { muatEnvArg } from './env-arg.js';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BATAS_BODY_VERCEL = 4.5 * 1000 * 1000; // "4.5 MB" request body Vercel Functions
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

/** Pola sumber vercel.json ("/admin/(.*)", "/((?!admin/).*)") → RegExp. Cukup untuk pola yang dipakai NaraVisi. */
export const polaKeRegex = (src) => new RegExp(`^${src}$`);

/** Server yang meniru platform Vercel untuk `handler` (default export api/index.js atau createHandler(env)). */
export function createVercelLokal({ handler, vercelJson = JSON.parse(readFileSync(path.join(BACKEND, 'vercel.json'), 'utf8')) }) {
  const statis = path.join(BACKEND, vercelJson.outputDirectory || 'public');
  const headerUntuk = (p) => Object.assign({}, ...(vercelJson.headers ?? [])
    .filter((h) => polaKeRegex(h.source).test(p)).flatMap((h) => h.headers.map((x) => ({ [x.key]: x.value }))));
  let nomor = 0;

  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://lokal');
    nomor += 1;
    // Header yang ditambahkan proxy Vercel (menimpa nilai dari klien: anti pemalsuan IP).
    req.headers['x-forwarded-for'] = req.socket.remoteAddress?.replace(/^::ffff:/, '') ?? '127.0.0.1';
    req.headers['x-forwarded-proto'] = 'https';
    req.headers['x-vercel-id'] = `lokal::${nomor}`;
    res.setHeader('x-vercel-id', `lokal::${nomor}`);

    const redirect = (vercelJson.redirects ?? []).find((r) => r.source === url.pathname);
    if (redirect) {
      res.writeHead(redirect.permanent ? 308 : 307, { location: redirect.destination });
      return res.end();
    }
    // Berkas statis lebih dulu (seperti Vercel): /admin/ → public/admin/index.html.
    const rel = decodeURIComponent(url.pathname).replace(/\/$/, '/index.html');
    const berkas = path.join(statis, path.normalize(rel));
    if (berkas.startsWith(statis) && req.method === 'GET') {
      try {
        if (statSync(berkas).isFile()) {
          res.writeHead(200, { 'content-type': MIME[path.extname(berkas)] ?? 'application/octet-stream', ...headerUntuk(url.pathname) });
          return res.end(readFileSync(berkas));
        }
      } catch { /* bukan berkas statis */ }
    }
    const rewrite = (vercelJson.rewrites ?? []).find((r) => polaKeRegex(r.source).test(url.pathname));
    if (!rewrite) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('NOT_FOUND');
    }
    const panjang = Number(req.headers['content-length'] ?? 0);
    if (panjang > BATAS_BODY_VERCEL) {
      // Body dibuang dulu, baru ditolak (Vercel juga membaca seluruh body sebelum menjawab 413).
      req.once('end', () => {
        res.writeHead(413, { 'content-type': 'text/plain', connection: 'close' });
        res.end('Request Entity Too Large\n\nFUNCTION_PAYLOAD_TOO_LARGE\n');
      }).resume();
      return undefined;
    }
    return handler(req, res);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = muatEnvArg(process.argv.slice(2));
  const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
  process.env.VERCEL = '1';
  if (args.includes('--gemini-tiruan')) {
    const { startGeminiTiruan } = await import('../test/support/geminiTiruan.js');
    const g = await startGeminiTiruan();
    process.env.GEMINI_BASE_URL = g.base;
    process.env.GEMINI_API_KEY ||= 'kunci-tiruan-lokal';
    process.env.GEMINI_MODELS ||= 'gemini-tiruan';
    console.log(`Gemini tiruan : ${g.base} (tanpa kunci asli, tanpa kuota)`);
  }
  const { createHandler } = await import('../api/index.js');
  const port = Number(opt('--port', 3005));
  createVercelLokal({ handler: createHandler(process.env) }).listen(port, '127.0.0.1', () => {
    console.log(`Vercel lokal  : http://127.0.0.1:${port} (vercel.json + api/index.js, VERCEL=1)`);
    console.log(`Uji asap      : node ../scripts/uji-asap-server.mjs --url http://127.0.0.1:${port}`);
  });
}
