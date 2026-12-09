// NaraVisi · scripts/audit-remote-code.mjs
// Fungsi   : Audit "kode yang dihosting dari jarak jauh" (Chrome Web Store, kebijakan MV3) pada ZIP atau folder extension.
//            GAGAL (kode keluar 1) bila ada: alamat CDN kode (jsDelivr, unpkg, cdnjs, esm.sh, …), URL berakhiran
//            .js/.mjs/.cjs/.wasm di luar extension, import()/importScripts()/new Worker()/<script src> ke http(s),
//            eval/new Function di kode NaraVisi sendiri, URL yang belum diklasifikasi, CSP manifest yang mengizinkan
//            sumber skrip luar, atau (dengan --toko) field "key" di manifest.
//            Paket toko (--toko) juga GAGAL bila masih membawa model offline: Transformers.js (vendor/transformers),
//            pengunduh model, atau sebutan huggingface.co/hf.co. Chrome Web Store menolak 1.2.3 (5 Des 2026, Blue Argon)
//            walau yang diunduh hanya bobot model (DATA) — maka paket toko dibuat tanpa model offline sama sekali.
//            URL yang boleh ada dikelompokkan: DATA (bobot model huggingface.co, alamat API server), DOKUMEN (tautan di
//            pesan galat/komentar pustaka), NAMESPACE (xmlns SVG), CONTOH (teks contoh/placeholder). Penolakan 1.2.1 →
//            TB-08; hasil audit: docs/testing/LAMPIRAN/audit-remote-code-1.2.2.md.
// Kebutuhan: kepatuhan Chrome Web Store (TB-08), PF-05, PF-06, PF-10
// Terkait  : scripts/tambal-vendor.mjs, scripts/paket_extension.py (memanggil skrip ini setiap build),
//            e2e/unit/audit-remote-code.test.mjs, docs/CHROME_WEB_STORE.md
// Pemakaian: npm run audit:remote-code                          (ZIP versi manifest di dist/, toko & rilis)
//            npm run audit:remote-code -- dist/naravisi-extension-1.2.2-edge.zip --toko
//            node scripts/audit-remote-code.mjs extension      (folder; --json untuk keluaran mesin)

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEKS = /\.(m?js|cjs|html?|json|css)$/i;

// ---------------------------------------------------------------------------
// Pembaca ZIP minimal (Node tidak punya bawaan): direktori pusat → entri → inflateRaw / stored.
// ---------------------------------------------------------------------------
export function bacaZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Bukan berkas ZIP (End of Central Directory tidak ditemukan).');
  const jumlah = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const berkas = new Map();
  for (let n = 0; n < jumlah; n += 1) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Direktori pusat ZIP rusak.');
    const metode = buf.readUInt16LE(p + 10);
    const ukuranZip = buf.readUInt32LE(p + 20);
    const panjangNama = buf.readUInt16LE(p + 28);
    const panjangExtra = buf.readUInt16LE(p + 30);
    const panjangKomentar = buf.readUInt16LE(p + 32);
    const lokal = buf.readUInt32LE(p + 42);
    const nama = buf.toString('utf8', p + 46, p + 46 + panjangNama);
    p += 46 + panjangNama + panjangExtra + panjangKomentar;
    if (nama.endsWith('/')) continue;
    const awal = lokal + 30 + buf.readUInt16LE(lokal + 26) + buf.readUInt16LE(lokal + 28);
    const mentah = buf.subarray(awal, awal + ukuranZip);
    if (metode !== 0 && metode !== 8) throw new Error(`${nama}: metode kompresi ${metode} tidak didukung.`);
    berkas.set(nama, () => (metode === 8 ? inflateRawSync(mentah) : Buffer.from(mentah)));
  }
  return berkas;
}

function bacaFolder(dir) {
  const berkas = new Map();
  const jalan = (d) => {
    for (const nama of readdirSync(d)) {
      const p = path.join(d, nama);
      if (statSync(p).isDirectory()) jalan(p);
      else berkas.set(path.relative(dir, p).split(path.sep).join('/'), () => readFileSync(p));
    }
  };
  jalan(dir);
  return berkas;
}

// ---------------------------------------------------------------------------
// Klasifikasi URL
// ---------------------------------------------------------------------------
/** Host CDN yang menyajikan KODE. Disebut di mana pun (dengan/tanpa skema) → GAGAL. */
export const CDN_KODE = [
  'cdn.jsdelivr.net', 'fastly.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com', 'esm.sh', 'cdn.skypack.dev',
  'ga.jspm.io', 'jspm.dev', 'raw.githubusercontent.com', 'ajax.googleapis.com', 'cdn.tailwindcss.com',
  'code.jquery.com', 'stackpath.bootstrapcdn.com', 'cdn.esm.sh', 'deno.land', 'www.gstatic.com',
];
const CDN_RE = new RegExp(CDN_KODE.map((h) => h.replace(/\./g, '\\.')).join('|'), 'i');
const URL_RE = /https?:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:[/?#][^\s"'`<>()\\]*)?/g;
const EKSTENSI_KODE = /\.(m?js|cjs|wasm)(?:[?#]|$)/i;
/** Arsip/berkas terkompresi di dalam paket (Edge Add-ons menolak paket yang memuatnya). */
const ARSIP_RE = /\.(gz|tgz|zip|crx|7z|rar|tar|bz2|xz|zst|br|lz4|cab|jar)$/i;

/** Berkas model offline (PF-10/PF-12) yang tidak boleh ada di paket toko; sama dengan BERKAS_MODEL di paket_extension.py. */
export const MODEL_OFFLINE = ['offscreen/florence.js', 'offscreen/whisper.js', 'offscreen/model-offline.js', 'shared/paket-model.js', 'pages/pengaturan-model.js'];
const HF_RE = /huggingface\.co|(^|[^\w.-])hf\.co\b/i;

/**
 * Aturan URL yang BOLEH ada: [kategori, uji(url, berkas), alasan]. Urutan penting (yang pertama cocok dipakai).
 * Kategori DATA = boleh diunduh saat berjalan tetapi bukan kode; DOKUMEN/NAMESPACE/CONTOH = tidak pernah diunduh.
 */
export const ATURAN = [
  ['NAMESPACE', (u) => /^http:\/\/www\.w3\.org\/(2000\/svg|1999\/xhtml|1999\/xlink)/.test(u), 'xmlns SVG/XHTML (pengenal, bukan unduhan)'],
  ['DOKUMEN', (u) => /^https:\/\/huggingface\.co\/docs\//.test(u), 'tautan dokumentasi di pesan galat Transformers.js'],
  ['DATA', (u) => /^https:\/\/(huggingface\.co|hf\.co)\/?$/.test(u), 'remoteHost bobot model (onnx/tokenizer/config) — DATA, diunduh hanya setelah izin pengguna (PF-10)'],
  ['DOKUMEN', (u) => /^https:\/\/(github\.com\/huggingface\/transformers\.js\/issues|gist\.github\.com\/)/.test(u), 'tautan laporan bug/rujukan di pesan galat Transformers.js'],
  ['DOKUMEN', (u) => /^https:\/\/(developer\.mozilla\.org|web\.dev)\//.test(u), 'tautan dokumentasi web di pesan galat pustaka'],
  ['DOKUMEN', (u) => /^http:\/\/en\.wikipedia\.org\/wiki\//.test(u), 'tautan Wikipedia di komentar jsQR'],
  ['DOKUMEN', (u) => u === 'https://f78rif.github.io/naravisi/privasi.html', 'tautan kebijakan privasi (dibuka pengguna di tab baru, bukan kode)'],
  ['DOKUMEN', (_u, f) => ['pages/beranda.html', 'pages/beranda.js', 'shared/perintah-suara.js'].includes(f), 'tautan navigasi situs & pencarian Google untuk Beranda/Perintah Suara (PF-12, bukan kode)'],
  ['DATA', (u, f) => f === 'shared/config.js' && u === 'https://naravisi.vercel.app/api/v1', 'alamat API server NaraVisi (JSON, bukan kode)'],
  ['CONTOH', (u, f) => f === 'shared/qr.js' && /^https:\/\/bank\.co\.id$/.test(u), 'contoh di komentar: "https://bank.co.id@jahat.com" (tautan QR menipu)'],
  ['CONTOH', (u, f) => ['shared/config.js', 'pages/pengaturan.js'].includes(f) && /^https?:\/\/(localhost(:\d+)?|nama(-anda)?(\.b4a\.run|\.hf\.space)|nama-naravisi\.hf\.space)(\/|$)/.test(u) && !/apiBase/.test(u), 'contoh alamat server di komentar/pesan pengaturan'],
  ['CONTOH', (u, f) => ['shared/config.js', 'pages/pengaturan.js'].includes(f) && /^https?:\/\/(https?:)?\/?\/?$/.test(u), 'awalan "https://" di pesan validasi'],
];

function klasifikasi(url, berkas, apiHost) {
  if (CDN_RE.test(url)) return { kategori: 'KODE', alasan: 'host CDN kode', gagal: true };
  if (EKSTENSI_KODE.test(new URL(url).pathname)) return { kategori: 'KODE', alasan: 'URL berkas JS/WASM di luar extension', gagal: true };
  if (apiHost && new URL(url).host === apiHost && berkas === 'shared/config.js') {
    return { kategori: 'DATA', alasan: 'alamat API server NaraVisi (JSON, bukan kode)', gagal: false };
  }
  for (const [kategori, uji, alasan] of ATURAN) if (uji(url, berkas)) return { kategori, alasan, gagal: false };
  return { kategori: 'TIDAK DIKENAL', alasan: 'URL belum diklasifikasi — tinjau lalu tambahkan ke ATURAN', gagal: true };
}

// ---------------------------------------------------------------------------
// Konstruksi kode dinamis
// ---------------------------------------------------------------------------
const POLA_DINAMIS = [
  // [nama, regex, gagalDiVendor, gagalDiKodeSendiri]
  ['import(URL jarak jauh)', /\bimport\(\s*["'`](https?:)?\/\//g, true, true],
  ['importScripts(URL jarak jauh)', /importScripts\(\s*["'`](https?:)?\/\//g, true, true],
  ['new Worker(URL jarak jauh)', /new\s+(Shared)?Worker\(\s*["'`](https?:)?\/\//g, true, true],
  ['<script src=http>', /<script[^>]*\ssrc\s*=\s*["']?(https?:)?\/\//gi, true, true],
  ['eval(', /(^|[^.\w$])eval\s*\(/g, false, true],
  ['new Function(', /new\s+Function\s*\(/g, false, true],
  ['import(dinamis)', /\bimport\(/g, false, false],
  ['importScripts(', /importScripts\(/g, false, false],
  ['new Worker(', /new\s+(Shared)?Worker\(/g, false, false],
];

/** Audit isi paket: Map nama → () => Buffer. */
export function audit(berkas, { toko = false } = {}) {
  const temuan = { url: [], dinamis: [], manifest: [], gagal: [] };
  const teks = (nama) => berkas.get(nama)().toString('utf8');
  if (!berkas.has('manifest.json')) {
    temuan.gagal.push('manifest.json tidak ada di akar paket');
    return temuan;
  }
  const config = berkas.has('shared/config.js') ? teks('shared/config.js') : '';
  const api = /apiBase:\s*'([^']+)'/.exec(config)?.[1];
  const apiHost = api ? new URL(api).host : null;

  for (const nama of [...berkas.keys()].sort()) {
    if (!TEKS.test(nama)) continue;
    const isi = teks(nama);
    const vendor = nama.startsWith('vendor/');
    const sisaCdn = isi.match(CDN_RE);
    if (sisaCdn && !isi.match(URL_RE)?.some((u) => CDN_RE.test(u))) {
      temuan.url.push({ berkas: nama, url: sisaCdn[0], kategori: 'KODE', alasan: 'nama host CDN kode (tanpa skema)', gagal: true });
    }
    const dilihat = new Set();
    for (const mentah of isi.match(URL_RE) ?? []) {
      const url = mentah.replace(/[.,;:]+$/, '');
      if (dilihat.has(url)) continue;
      dilihat.add(url);
      let k;
      try {
        k = klasifikasi(url, nama, apiHost);
      } catch {
        k = { kategori: 'CONTOH', alasan: 'potongan teks, bukan URL utuh', gagal: false };
      }
      temuan.url.push({ berkas: nama, url, ...k });
    }
    for (const [pola, re, gagalVendor, gagalSendiri] of POLA_DINAMIS) {
      const n = (isi.match(re) || []).length;
      if (!n) continue;
      const gagal = vendor ? gagalVendor : gagalSendiri;
      temuan.dinamis.push({ berkas: nama, pola, jumlah: n, gagal });
    }
  }

  // Manifest: CSP tanpa sumber skrip luar; paket toko tanpa "key"; tidak ada update_url.
  const m = JSON.parse(teks('manifest.json'));
  const csp = m.content_security_policy ?? {};
  for (const [jenis, nilai] of Object.entries(typeof csp === 'string' ? { lama: csp } : csp)) {
    const scriptSrc = /script-src([^;]*)/.exec(nilai)?.[1]?.trim().split(/\s+/) ?? [];
    const asing = scriptSrc.filter((t) => !["'self'", "'wasm-unsafe-eval'", "'none'"].includes(t));
    temuan.manifest.push({ cek: `CSP ${jenis}`, nilai, ok: !asing.length, catatan: asing.length ? `sumber skrip tidak diizinkan: ${asing.join(' ')}` : "hanya 'self' (+ 'wasm-unsafe-eval')" });
  }
  if (!Object.keys(csp).length) temuan.manifest.push({ cek: 'CSP extension_pages', nilai: '(bawaan MV3)', ok: true, catatan: "bawaan: script-src 'self'" });
  if (m.manifest_version !== 3) temuan.manifest.push({ cek: 'manifest_version', nilai: m.manifest_version, ok: false, catatan: 'harus 3' });
  temuan.manifest.push({ cek: 'update_url', nilai: m.update_url ?? '-', ok: !m.update_url, catatan: 'toko yang memperbarui, bukan server sendiri' });
  if (toko) temuan.manifest.push({ cek: 'field "key" (paket toko)', nilai: 'key' in m ? 'ada' : 'tidak ada', ok: !('key' in m), catatan: 'toko memberi ID sendiri' });
  // Edge Add-ons 1.2.5: "The uploaded package consists of a compressed file" → tidak boleh ada arsip/berkas terkompresi.
  // Juga arsip yang tertanam di berkas biner (mis. ZIP labels.txt di ujung model .tflite MediaPipe): pembaca ZIP
  // menganggap berkas seperti itu sebagai arsip.
  const ZIP_SIG = [Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from([0x50, 0x4b, 0x05, 0x06])];
  const terkompresi = [...berkas.keys()].filter((n) => ARSIP_RE.test(n)
    || (!TEKS.test(n) && ZIP_SIG.some((sig) => berkas.get(n)().includes(sig))));
  temuan.manifest.push({ cek: 'berkas terkompresi di dalam paket', nilai: terkompresi.join(', ') || '-', ok: !terkompresi.length, catatan: terkompresi.length ? 'Edge Add-ons menolak → simpan tanpa kompresi' : 'tidak ada' });
  if (toko) {
    // Blue Argon 1.2.3: paket toko tanpa pustaka ML + pengunduh model dari huggingface.co.
    const modelOffline = [...berkas.keys()].filter((n) => n.startsWith('vendor/transformers/') || MODEL_OFFLINE.includes(n));
    const sebutHf = [...berkas.keys()].filter((n) => TEKS.test(n) && HF_RE.test(teks(n)));
    temuan.manifest.push({ cek: 'model offline (paket toko)', nilai: modelOffline.join(', ') || '-', ok: !modelOffline.length, catatan: modelOffline.length ? 'Transformers.js / pengunduh model masih ikut' : 'tanpa Transformers.js & pengunduh model' });
    // Izin host luas wajib (host_permissions/content_scripts) → tinjauan mendalam; di paket toko harus opsional.
    const luas = (pola) => pola === '<all_urls>' || /^(\*|https?):\/\/\*\//.test(pola);
    const hostWajib = [...(m.host_permissions ?? []), ...(m.content_scripts ?? []).flatMap((c) => c.matches ?? [])].filter(luas);
    temuan.manifest.push({ cek: 'izin host luas (paket toko)', nilai: hostWajib.join(', ') || '-', ok: !hostWajib.length, catatan: hostWajib.length ? 'masih wajib → pindahkan ke optional_host_permissions' : 'opsional (diminta saat pengguna setuju)' });
    temuan.manifest.push({ cek: 'huggingface.co (paket toko)', nilai: sebutHf.join(', ') || '-', ok: !sebutHf.length, catatan: sebutHf.length ? `masih disebut di ${sebutHf.join(', ')}` : 'tidak disebut' });
  }
  for (const sumber of [m.background?.service_worker, ...(m.content_scripts ?? []).flatMap((c) => c.js ?? [])].filter(Boolean)) {
    const ok = !/^(https?:)?\/\//.test(sumber) && berkas.has(sumber);
    temuan.manifest.push({ cek: `skrip manifest ${sumber}`, nilai: sumber, ok, catatan: ok ? 'ada di paket' : 'tidak ada di paket / jarak jauh' });
  }
  for (const w of berkas.keys()) if (/\.wasm$/.test(w)) temuan.manifest.push({ cek: 'wasm dibundel', nilai: w, ok: true, catatan: 'di dalam paket' });

  temuan.gagal.push(
    ...temuan.url.filter((u) => u.gagal).map((u) => `${u.kategori}: ${u.url} (${u.berkas}) — ${u.alasan}`),
    ...temuan.dinamis.filter((d) => d.gagal).map((d) => `${d.pola} ×${d.jumlah} di ${d.berkas}`),
    ...temuan.manifest.filter((c) => !c.ok).map((c) => `manifest ${c.cek}: ${c.catatan}`),
  );
  return { ...temuan, versi: m.version, api: api ?? null };
}

export function auditJalur(jalur, opsi) {
  const isi = statSync(jalur).isDirectory() ? bacaFolder(jalur) : bacaZip(readFileSync(jalur));
  return audit(isi, opsi);
}

function cetak(jalur, h) {
  const rel = path.relative(ROOT, path.resolve(jalur)).split(path.sep).join('/') || jalur;
  console.log(`\nAudit kode jarak jauh: ${rel} (versi ${h.versi ?? '?'})`);
  const perKategori = {};
  for (const u of h.url) perKategori[u.kategori] = (perKategori[u.kategori] ?? 0) + 1;
  console.log(`  URL ditemukan   : ${h.url.length} (${Object.entries(perKategori).map(([k, n]) => `${k} ${n}`).join(', ') || '-'})`);
  for (const u of h.url) console.log(`    ${u.gagal ? '✘' : '·'} [${u.kategori}] ${u.url}  — ${u.berkas}`);
  console.log(`  Kode dinamis    : ${h.dinamis.map((d) => `${d.pola}×${d.jumlah} ${d.berkas}${d.gagal ? ' ✘' : ''}`).join('; ') || '-'}`);
  for (const c of h.manifest.filter((x) => !x.cek.startsWith('wasm'))) console.log(`  ${c.ok ? '✔' : '✘'} ${c.cek}: ${c.catatan}`);
  console.log(`  WASM dibundel   : ${h.manifest.filter((x) => x.cek.startsWith('wasm')).map((x) => x.nilai).join(', ') || '-'}`);
  if (h.gagal.length) {
    console.log(`  HASIL: GAGAL (${h.gagal.length})`);
    for (const g of h.gagal) console.log(`    - ${g}`);
  } else {
    console.log('  HASIL: BERSIH — tidak ada kode jarak jauh; yang diunduh hanya DATA (bobot model, alamat API).');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const tokoPaksa = args.includes('--toko');
  let target = args.filter((a) => !a.startsWith('--'));
  if (!target.length) {
    const versi = JSON.parse(readFileSync(path.join(ROOT, 'extension/manifest.json'), 'utf8')).version;
    target = [`dist/naravisi-extension-${versi}-edge.zip`, `dist/naravisi-extension-${versi}.zip`]
      .map((p) => path.join(ROOT, p)).filter((p) => existsSync(p));
    if (!target.length) {
      console.error(`Tidak ada ZIP versi ${versi} di dist/. Buat dulu: npm run build:extension -- --api https://<proyek>.vercel.app --toko`);
      process.exit(1);
    }
  }
  let gagal = 0;
  const semua = [];
  for (const t of target) {
    const toko = tokoPaksa || /-edge\.zip$/.test(t);
    let h;
    try {
      h = auditJalur(t, { toko });
    } catch (err) {
      console.error(`GAGAL membaca ${t}: ${err.message}`);
      process.exit(1);
    }
    semua.push({ jalur: t, toko, ...h });
    if (!json) cetak(t, h);
    if (h.gagal.length) gagal += 1;
  }
  if (json) console.log(JSON.stringify(semua, null, 2));
  process.exit(gagal ? 1 : 0);
}
