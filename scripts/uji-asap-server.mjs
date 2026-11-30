// NaraVisi · scripts/uji-asap-server.mjs
// Fungsi   : Uji asap server yang sudah berjalan (kontainer Docker lokal, Render, atau start.sh di laptop):
//            GET /api/v1/health 200 → daftar akun sementara → login → 1 deskripsi (Gemini) → hapus akun sementara.
// Kebutuhan: deploy (Render), DP-01/DP-04/DP-05 versi otomatis
// Terkait  : render.yaml, deploy/huggingface/start.sh, scripts/ukur-ram-server.mjs, docs/DEPLOY_GRATIS.md
//
// Pemakaian: node scripts/uji-asap-server.mjs --url http://localhost:7860 [--out hasil.txt]
//            node scripts/uji-asap-server.mjs --url https://NAMA.onrender.com
// Satu deskripsi = satu panggilan Gemini sungguhan (memakai 1 kuota akun sementara). Tidak mencetak token/sandi.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d = null) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const url = opt('--url');
if (!url) {
  console.error('Pemakaian: node scripts/uji-asap-server.mjs --url <alamat server> [--out berkas]');
  process.exit(2);
}
const base = `${url.replace(/\/+$/, '').replace(/\/api\/v1$/, '')}/api/v1`;
const hasil = [];
let gagal = 0;
function catat(ok, teks) {
  if (!ok) gagal += 1;
  hasil.push(`${ok ? 'LULUS' : 'GAGAL'}  ${teks}`);
  console.log(hasil.at(-1));
}
async function panggil(method, p, body, token) {
  const t0 = Date.now();
  const r = await fetch(`${base}${p}`, {
    method,
    headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120000), // server Render yang tidur butuh ±1 menit untuk bangun
  });
  return { status: r.status, ms: Date.now() - t0, data: await r.json().catch(() => null) };
}

hasil.push(`Uji asap server NaraVisi — ${new Date().toISOString()} — ${base.replace(/\/\/[^/]*@/, '//')}`);
// Backend bisa sudah menjawab sebelum ai-service selesai menyala (start.sh menjalankan keduanya bersamaan):
// tunggu ai.ok paling lama 90 dtk.
let h = await panggil('GET', '/health');
for (const batas = Date.now() + 90000; h.data?.ai?.ok !== true && Date.now() < batas; ) {
  await new Promise((r) => setTimeout(r, 2000));
  h = await panggil('GET', '/health');
}
catat(h.status === 200 && h.data?.status === 'ok' && h.data?.ai?.ok === true, `GET /health → ${h.status}, status=${h.data?.status}, ai.ok=${h.data?.ai?.ok}, provider=${h.data?.ai?.provider ?? '-'} (${h.ms} ms)`);

const email = `uji-asap-${Date.now()}@uji.id`;
const sandi = `asap-${Math.random().toString(36).slice(2)}A1`;
const reg = await panggil('POST', '/auth/register', { nama: 'Uji Asap', email, kata_sandi: sandi });
catat(reg.status === 201 && Boolean(reg.data?.token), `POST /auth/register akun sementara → ${reg.status}`);
const login = await panggil('POST', '/auth/login', { email, kata_sandi: sandi });
catat(login.status === 200 && Boolean(login.data?.token), `POST /auth/login → ${login.status}`);
const token = login.data?.token ?? reg.data?.token;

if (token) {
  const gambar = readFileSync(path.join(ROOT, 'ai-service/eval/data/images/img-0001.jpg'));
  const d = await panggil('POST', '/descriptions', { image_base64: gambar.toString('base64'), page_url: 'https://contoh.id/', lang: 'id' }, token);
  const teks = String(d.data?.text ?? '');
  catat([200, 201].includes(d.status) && teks.length > 0,
    `POST /descriptions → ${d.status}, provider=${d.data?.provider ?? '-'}, ${teks.length} karakter (${d.ms} ms)${d.data?.error ? `, galat=${d.data.error.code}` : ''}`);
  if (teks) hasil.push(`       cuplikan: "${teks.slice(0, 120)}${teks.length > 120 ? '…' : ''}"`);
  const del = await panggil('DELETE', '/me', { konfirmasi: 'HAPUS', kata_sandi: sandi }, token);
  catat(del.status === 200, `DELETE /me (hapus akun sementara) → ${del.status}`);
}
hasil.push(gagal ? `${gagal} langkah GAGAL` : 'Semua langkah lulus');
console.log(hasil.at(-1));
const out = opt('--out');
if (out) writeFileSync(out, `${hasil.join('\n')}\n`);
process.exit(gagal ? 1 : 0);
