// NaraVisi · scripts/uji-asap-server.mjs
// Fungsi   : Uji asap server yang sudah berjalan (Vercel *.vercel.app, ngrok, kontainer Docker lokal, atau laptop):
//            waktu respons pertama (server bangun) & berikutnya, HTTPS valid, header keamanan, CORS menolak origin asing,
//            /health tanpa rahasia/versi sensitif, CORS menerima ID extension NaraVisi (ZIP & Chrome Web Store), batas
//            body 4 MB (413 IMAGE_TOO_LARGE), header /admin/, daftar akun sementara → login → 1 deskripsi (kuota
//            dikembalikan bila AI gagal) → batas login gagal (rate limit) → hapus akun sementara. Log disensor.
//            Vercel dikenali dari header x-vercel-id; skema belum dimigrasi → GAGAL dengan petunjuk db:migrate.
// Kebutuhan: deploy (Vercel/ngrok), DP-01..DP-08 versi otomatis, PF-13 (status penyedia di /health)
// Terkait  : backend/vercel.json, backend/api/index.js, docs/DEPLOY_VERCEL.md, docs/testing/BLACKBOX_NaraVisi.md (5.6)
//
// Pemakaian: node scripts/uji-asap-server.mjs --url https://<proyek>.vercel.app [--out log.txt] [--tanpa-deskripsi]
//            [--origin-ext chrome-extension://ID1,chrome-extension://ID2]   (bawaan: ID ZIP & ID Chrome Web Store)
//            node scripts/uji-asap-server.mjs --url http://localhost:3000 --out hasil.txt
// Satu deskripsi = satu panggilan Gemini sungguhan (memakai 1 kuota). --tanpa-deskripsi melewatinya (hemat kuota).
// Kode keluar 1 bila ada langkah GAGAL. CATATAN = informasi, bukan kegagalan.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d = null) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const flag = (n) => args.includes(n);
const url = opt('--url');
if (!url) {
  console.error('Pemakaian: node scripts/uji-asap-server.mjs --url <alamat server> [--out berkas] [--tanpa-deskripsi]');
  process.exit(2);
}
const origin = url.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
const base = `${origin}/api/v1`;
const isHttps = origin.startsWith('https://');
const ORIGIN_ASING = opt('--origin-asing', 'https://situs-asing.example');
const ORIGIN_EXT = opt('--origin-ext', 'chrome-extension://lmiclmfijkhmammedbldehbpbbfmhhme,chrome-extension://hnkmbjadckjfebebneacogbgeldiffkn')
  .split(',').map((o) => o.trim()).filter(Boolean);

// --- Penyensor: apa pun yang mirip rahasia tidak pernah masuk log --------------------------------------------------
const rahasiaDinamis = new Set();
const POLA_RAHASIA = [
  /AIza[0-9A-Za-z_-]{20,}/g, // kunci Google/Gemini
  /sk-or-v1-[0-9a-f]{20,}/gi, // OpenRouter
  /hf_[0-9A-Za-z]{20,}/g, // Hugging Face
  /eyJ[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]{10,}\.[0-9A-Za-z_-]{10,}/g, // JWT
  /(mysql|postgres(ql)?):\/\/[^\s"']+/gi, // URL database
  /SB-Mid-server-[0-9A-Za-z_-]+/g, // kunci server Midtrans Sandbox
];
export function sensor(teks) {
  let out = String(teks);
  for (const s of rahasiaDinamis) if (s) out = out.split(s).join('[DISENSOR]');
  for (const p of POLA_RAHASIA) out = out.replace(p, '[DISENSOR]');
  return out;
}

const hasil = [];
let gagal = 0;
function tulis(baris) {
  const b = sensor(baris);
  hasil.push(b);
  console.log(b);
}
function catat(ok, teks) {
  if (!ok) gagal += 1;
  tulis(`${ok ? 'LULUS ' : 'GAGAL '} ${teks}`);
}
const info = (teks) => tulis(`CATATAN ${teks}`);

async function panggil(method, p, { body, token, headers = {}, timeoutMs = 120000 } = {}) {
  const t0 = Date.now();
  try {
    const r = await fetch(`${base}${p}`, {
      method,
      headers: {
        accept: 'application/json',
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs), // server Back4app yang tidur butuh ±1 menit untuk bangun
    });
    const teks = await r.text();
    let data = null;
    try {
      data = JSON.parse(teks);
    } catch {
      /* bukan JSON (mis. halaman "sedang dinyalakan") */
    }
    return { status: r.status, ms: Date.now() - t0, data, teks, headers: r.headers };
  } catch (err) {
    return { status: 0, ms: Date.now() - t0, data: null, teks: '', headers: new Headers(), galat: err?.cause?.code || err?.name || 'galat' };
  }
}

const waktuWita = () =>
  new Date().toLocaleString('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'long', timeStyle: 'medium' }) + ' WITA';
tulis(`Uji asap server NaraVisi — ${new Date().toISOString()} (${waktuWita()})`);
tulis(`Server: ${origin}`);

// --- 1. Waktu respons pertama (bangun) & /health ------------------------------------------------------------------
const tMulai = Date.now();
let h = await panggil('GET', '/health');
const pertama = h;
// Back4app/Render: selama kontainer menyala proxy menjawab 502/503/halaman HTML. Ulangi sampai JSON & ai.ok (≤ 150 dtk).
for (const batas = Date.now() + 150000; (h.status !== 200 || h.data?.ai?.ok !== true) && Date.now() < batas; ) {
  await new Promise((r) => setTimeout(r, 3000));
  h = await panggil('GET', '/health');
}
info(`Respons pertama: status ${pertama.status || pertama.galat} dalam ${pertama.ms} ms${pertama.status === 200 ? '' : ' (server sedang bangun)'}`);
const diVercel = Boolean(h.headers.get('x-vercel-id'));
info(`Platform: ${diVercel ? 'Vercel (header x-vercel-id ada)' : 'bukan Vercel / tidak terdeteksi'}; mode AI: ${h.data?.ai?.mode ?? 'service'}`);
if (h.data?.error?.code === 'DB_BELUM_DIMIGRASI') {
  catat(false, 'Basis data belum dimigrasi → jalankan: cd backend && npm run db:migrate -- --env <berkas env TiDB> (docs/DEPLOY_VERCEL.md)');
} else if (h.data?.error?.code === 'KONFIGURASI_BELUM_LENGKAP') {
  catat(false, 'Konfigurasi server belum lengkap → lihat log fungsi di dasbor Vercel (Environment Variables)');
}
info(`Server siap (health 200 + ai.ok) setelah ${Date.now() - tMulai} ms sejak permintaan pertama`);
catat(h.status === 200 && h.data?.status === 'ok' && h.data?.ai?.ok === true,
  `GET /health → ${h.status}, status=${h.data?.status}, ai.ok=${h.data?.ai?.ok}, provider=${h.data?.ai?.provider ?? h.data?.ai?.chain?.join('→') ?? '-'}`);
if (h.data?.cache) info(`Cache deskripsi: ${h.data.cache.penyimpanan ?? 'memori'}, ${h.data.cache.entri ?? '-'} entri`);
const ulang = [];
for (let i = 0; i < 3; i += 1) ulang.push((await panggil('GET', '/health')).ms);
const urut = [...ulang].sort((a, b) => a - b);
info(`Waktu /health berikutnya (server sudah bangun): ${ulang.join(', ')} ms (median ${urut[1]} ms)`);

// Status penyedia AI (PF-13): nama & siap/istirahat saja.
const penyedia = Array.isArray(h.data?.ai?.providers) ? h.data.ai.providers : [];
if (penyedia.length) {
  info(`Penyedia AI: ${penyedia.map((p) => `${p.name}${p.model ? `/${p.model}` : ''}=${p.state}${p.istirahat_detik ? ` (${p.istirahat_detik} dtk)` : ''}`).join(', ')}`);
}

// --- 2. /health tidak membocorkan rahasia atau versi sensitif ------------------------------------------------------
const POLA_BOCOR = [
  [/AIza[0-9A-Za-z_-]{20,}/, 'kunci Google'],
  [/sk-or-v1-/i, 'kunci OpenRouter'],
  [/hf_[0-9A-Za-z]{20,}/, 'token Hugging Face'],
  [/(mysql|postgres(ql)?):\/\//i, 'URL database'],
  [/password|kata_sandi|jwt_secret|server_key|api_key|secret/i, 'nama variabel rahasia'],
  [/\b(node|python|uvicorn|express|fastapi)[ /]v?\d+\.\d+/i, 'versi perangkat lunak'],
  [/[A-Z]:\\\\|\/home\/|\/usr\/|\/app\//, 'path berkas server'],
];
const bocor = POLA_BOCOR.filter(([p]) => p.test(h.teks)).map(([, n]) => n);
catat(bocor.length === 0, `/health tanpa rahasia/versi sensitif${bocor.length ? ` — DITEMUKAN: ${bocor.join(', ')}` : ''}`);
catat(!h.headers.get('x-powered-by'), `Header X-Powered-By tidak ada${h.headers.get('x-powered-by') ? ` (ada: ${h.headers.get('x-powered-by')})` : ''}`);
const server = h.headers.get('server');
if (server && /\d/.test(server)) info(`Header Server memuat versi: "${server}" (diatur platform hosting, bukan aplikasi)`);
else info(`Header Server: ${server ? `"${server}" (tanpa versi)` : 'tidak ada'}`);

// --- 3. HTTPS & header keamanan -----------------------------------------------------------------------------------
if (isHttps) {
  // fetch Node menolak sertifikat tidak sah/kedaluwarsa/nama tidak cocok → status 0 dengan kode galat TLS.
  catat(h.status === 200, `HTTPS valid (sertifikat diterima Node.js/OpenSSL tanpa pengecualian)${h.galat ? ` — galat: ${h.galat}` : ''}`);
  const httpUrl = origin.replace(/^https:/, 'http:');
  try {
    const r = await fetch(`${httpUrl}/api/v1/health`, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
    const lokasi = r.headers.get('location') || '';
    info(`http:// → ${r.status}${lokasi ? ` ke ${lokasi.replace(/\?.*$/, '')}` : ''} (pengalihan ke HTTPS ${[301, 302, 307, 308].includes(r.status) && lokasi.startsWith('https://') ? 'ADA' : 'tidak terlihat'})`);
  } catch (err) {
    info(`http:// tidak menjawab (${err?.cause?.code || err?.name}) — hanya HTTPS yang terbuka`);
  }
  const hsts = h.headers.get('strict-transport-security');
  const maxAge = Number(/max-age=(\d+)/i.exec(hsts ?? '')?.[1] ?? 0);
  catat(maxAge >= 15552000, `Strict-Transport-Security: ${hsts ?? 'TIDAK ADA'}${hsts && maxAge < 15552000 ? ' (max-age < 15552000)' : ''}`);
} else {
  info('Alamat bukan https:// (uji lokal) — cek HTTPS & HSTS dilewati');
}
catat(h.headers.get('x-content-type-options') === 'nosniff', `X-Content-Type-Options: ${h.headers.get('x-content-type-options') ?? 'TIDAK ADA'}`);
catat(h.headers.get('referrer-policy') === 'no-referrer', `Referrer-Policy: ${h.headers.get('referrer-policy') ?? 'TIDAK ADA'}`);

// --- 4. CORS menolak origin asing ---------------------------------------------------------------------------------
const corsGet = await panggil('GET', '/health', { headers: { origin: ORIGIN_ASING } });
const acaoGet = corsGet.headers.get('access-control-allow-origin');
catat(!acaoGet, `CORS GET dari ${ORIGIN_ASING} → Access-Control-Allow-Origin ${acaoGet ? `"${acaoGet}" (BOCOR)` : 'tidak dikirim (ditolak)'}`);
const pre = await panggil('OPTIONS', '/auth/login', {
  headers: { origin: ORIGIN_ASING, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
});
const acaoPre = pre.headers.get('access-control-allow-origin');
catat(!acaoPre && acaoPre !== '*', `CORS preflight OPTIONS dari origin asing → ${pre.status}, Allow-Origin ${acaoPre ? `"${acaoPre}" (BOCOR)` : 'tidak dikirim (ditolak)'}`);
for (const ext of ORIGIN_EXT) {
  const r = await panggil('OPTIONS', '/descriptions', {
    headers: { origin: ext, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' },
  });
  const acao = r.headers.get('access-control-allow-origin');
  catat(acao === ext, `CORS preflight dari ${ext} → ${r.status}, Allow-Origin ${acao ? `"${acao}"` : 'TIDAK ADA (tambahkan ke ALLOWED_ORIGINS)'}`);
}

// --- 4b. Batas body 4 MB & panel admin -----------------------------------------------------------------------------
const besar = await panggil('POST', '/descriptions', { body: { image_base64: 'A'.repeat(4 * 1024 * 1024 + 64), lang: 'id' } });
catat(besar.status === 413 && besar.data?.error?.code === 'IMAGE_TOO_LARGE',
  `Body > 4 MB → ${besar.status} ${besar.data?.error?.code ?? besar.galat ?? ''} (pesan jelas, bukan galat platform)`.trim());
try {
  const adm = await fetch(`${origin}/admin/`, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
  catat(adm.status === 200 && adm.headers.get('x-frame-options') === 'DENY' && /frame-ancestors 'none'/.test(adm.headers.get('content-security-policy') ?? ''),
    `GET /admin/ → ${adm.status}, X-Frame-Options ${adm.headers.get('x-frame-options') ?? 'TIDAK ADA'}, CSP ${adm.headers.get('content-security-policy') ? 'ada' : 'TIDAK ADA'}`);
} catch (err) {
  catat(false, `GET /admin/ gagal (${err?.cause?.code || err?.name})`);
}

// --- 5. Akun sementara: daftar → login → deskripsi → rate limit → hapus ---------------------------------------------
const email = `uji-asap-${Date.now()}@uji.id`;
const sandi = `asap-${Math.random().toString(36).slice(2)}A1`;
rahasiaDinamis.add(sandi);
const reg = await panggil('POST', '/auth/register', { body: { nama: 'Uji Asap', email, kata_sandi: sandi } });
if (reg.data?.token) rahasiaDinamis.add(reg.data.token);
catat(reg.status === 201 && Boolean(reg.data?.token), `POST /auth/register akun sementara → ${reg.status} (${reg.ms} ms)`);
const login = await panggil('POST', '/auth/login', { body: { email, kata_sandi: sandi } });
if (login.data?.token) rahasiaDinamis.add(login.data.token);
catat(login.status === 200 && Boolean(login.data?.token), `POST /auth/login → ${login.status} (${login.ms} ms)`);
const token = login.data?.token ?? reg.data?.token;

if (token) {
  if (flag('--tanpa-deskripsi')) {
    info('Deskripsi dilewati (--tanpa-deskripsi, hemat kuota Gemini)');
  } else {
    const gambar = readFileSync(path.join(ROOT, 'ai-service/eval/data/images/img-0001.jpg'));
    const d = await panggil('POST', '/descriptions', {
      body: { image_base64: gambar.toString('base64'), page_url: 'https://contoh.id/', lang: 'id' },
      token,
    });
    const teks = String(d.data?.text ?? '');
    const kode = d.data?.error?.code;
    catat([200, 201].includes(d.status) && teks.length > 0,
      `POST /descriptions → ${d.status}, provider=${d.data?.provider ?? '-'}, cadangan=${d.data?.fallback ?? '-'}, cache=${d.data?.cache ?? '-'}, ${teks.length} karakter (${d.ms} ms)${kode ? `, galat=${kode}` : ''}`);
    if (teks) tulis(`        cuplikan: "${teks.slice(0, 120)}${teks.length > 120 ? '…' : ''}"`);
    if (kode) {
      tulis(`        pesan: "${String(d.data?.error?.message ?? '').slice(0, 160)}"`);
      const q = await panggil('GET', '/me/quota', { token });
      catat(q.data?.terpakai === 0, `AI gagal → kuota pengguna dikembalikan (terpakai=${q.data?.terpakai ?? '-'})`);
    }
  }

  // Rate limit: 10 login salah per (akun, IP) → percobaan ke-11 ditolak 429; bila IP klien tidak terbaca benar di balik
  // proxy berlapis, batas per akun (20) yang menahan → 429 pada percobaan ke-21. Hanya akun sementara ini yang terkunci.
  let terakhir = null;
  let ke = 0;
  while (ke < 25) {
    ke += 1;
    terakhir = await panggil('POST', '/auth/login', { body: { email, kata_sandi: 'sandi-salah-uji' }, timeoutMs: 30000 });
    if (terakhir.status === 429) break;
  }
  const kena = terakhir?.status === 429 && terakhir.data?.error?.code === 'TOO_MANY_ATTEMPTS';
  catat(kena, `Rate limit login gagal → ${terakhir?.status} ${terakhir?.data?.error?.code ?? ''} pada percobaan ke-${ke}`.trim());
  if (kena) {
    info(ke <= 11 ? 'Batas per IP bekerja (IP klien terbaca benar di balik proxy)'
      : 'Yang menahan batas per AKUN; IP klien tidak terbaca tetap → periksa TRUST_PROXY (jumlah hop proxy)');
  }

  const del = await panggil('DELETE', '/me', { body: { konfirmasi: 'HAPUS', kata_sandi: sandi }, token });
  catat(del.status === 200, `DELETE /me (hapus akun sementara) → ${del.status}`);
}

tulis(gagal ? `${gagal} langkah GAGAL` : 'Semua langkah lulus');
const out = opt('--out');
if (out) {
  mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  writeFileSync(out, `${hasil.join('\n')}\n`);
}
process.exit(gagal ? 1 : 0);
