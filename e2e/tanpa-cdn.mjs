// NaraVisi · e2e/tanpa-cdn.mjs
// Fungsi   : Uji e2e "nol kode jarak jauh" (TB-08, penolakan Chrome Web Store 1.2.1): extension dijalankan di Chromium
//            dengan SEMUA nama host diblokir di resolver (--host-resolver-rules "MAP * ~NOTFOUND"), kecuali domain DATA
//            model (huggingface.co, hf.co beserta subdomainnya) dan localhost. Lalu fitur yang memakai pustaka WASM
//            dijalankan sungguhan: OCR Tesseract (PF-06), deteksi objek MediaPipe (PF-05), Florence-2 Transformers.js +
//            ONNX Runtime (PF-10, bobot diunduh dari huggingface.co sebagai DATA). Seluruh lalu lintas jaringan browser
//            (service worker, dokumen offscreen, worker) dicatat dengan --log-net-log; uji GAGAL bila ada satu saja
//            permintaan ke host CDN kode atau ke host selain yang diizinkan, walau permintaan itu gagal.
// Kebutuhan: PF-05, PF-06, PF-10, kepatuhan Chrome Web Store (TB-08)
// Terkait  : scripts/tambal-vendor.mjs, scripts/audit-remote-code.mjs, docs/testing/LAMPIRAN/audit-remote-code-1.2.2.md
// Pemakaian: cd e2e && npm run test:tanpa-cdn                          (folder ../extension)
//            npm run test:tanpa-cdn -- --zip ../dist/naravisi-extension-1.2.2-edge.zip   (isi ZIP toko yang dikirim)
//            npm run test:tanpa-cdn -- --tanpa-florence                 (lewati unduhan ±384 MB)
//            Bobot Florence-2 disimpan di profil e2e/.profil-tanpa-cdn (tidak masuk git) agar tidak diunduh ulang.

import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bacaZip, CDN_KODE } from '../scripts/audit-remote-code.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const args = process.argv.slice(2);
const zipArg = args.includes('--zip') ? path.resolve(args[args.indexOf('--zip') + 1]) : null;
const denganFlorence = !args.includes('--tanpa-florence');

// Domain DATA yang diizinkan (bobot model, tokenizer, config). Semua host lain → ~NOTFOUND.
const DATA_DIIZINKAN = ['huggingface.co', '*.huggingface.co', 'hf.co', '*.hf.co'];
const PENANDA_UJI = 'naravisi-uji-blokir'; // permintaan sengaja di langkah pertama (bukti blokir), dikecualikan dari tally
const hostDiizinkan = (h) => h === 'localhost' || h === '127.0.0.1' || /(^|\.)(huggingface\.co|hf\.co)$/i.test(h);

// --- Extension yang diuji: folder kerja atau isi ZIP toko (diekstrak ke jalur tetap agar ID & cache model stabil) ---
let extensionDir = path.join(ROOT, 'extension');
if (zipArg) {
  extensionDir = path.join(here, '.paket-tanpa-cdn');
  rmSync(extensionDir, { recursive: true, force: true });
  for (const [nama, baca] of bacaZip(readFileSync(zipArg))) {
    const tujuan = path.join(extensionDir, nama);
    mkdirSync(path.dirname(tujuan), { recursive: true });
    writeFileSync(tujuan, baca());
  }
}
const versi = JSON.parse(readFileSync(path.join(extensionDir, 'manifest.json'), 'utf8')).version;

const profileDir = path.join(here, '.profil-tanpa-cdn');
mkdirSync(profileDir, { recursive: true });
const netLog = path.join(here, 'screenshots', `netlog-tanpa-cdn-${Date.now()}.json`);
mkdirSync(path.dirname(netLog), { recursive: true });

const aturanResolver = ['MAP * ~NOTFOUND', ...DATA_DIIZINKAN.map((h) => `EXCLUDE ${h}`), 'EXCLUDE localhost', 'EXCLUDE 127.0.0.1'].join(', ');
const context = await chromium.launchPersistentContext(profileDir, {
  channel: 'chromium',
  headless: true,
  args: [
    `--disable-extensions-except=${extensionDir}`,
    `--load-extension=${extensionDir}`,
    `--host-resolver-rules=${aturanResolver}`,
    `--log-net-log=${netLog}`,
    '--net-log-capture-mode=Default',
    // Lalu lintas latar Chromium sendiri (pembaruan komponen, akun Google) bukan dari extension: dimatikan agar net-log
    // hanya berisi permintaan yang dipicu extension.
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--no-default-browser-check',
  ],
});

const hasil = [];
async function langkah(nama, fn) {
  const t0 = Date.now();
  try {
    const info = await fn();
    hasil.push({ nama, ok: true });
    console.log(`  ✔ ${nama} (${((Date.now() - t0) / 1000).toFixed(1)} dtk)${info ? `\n      ${info}` : ''}`);
  } catch (err) {
    hasil.push({ nama, ok: false });
    console.log(`  ✘ ${nama}\n    ${String(err?.message || err).split('\n').slice(0, 6).join('\n    ')}`);
  }
}

const dataUrlBerkas = (p) => `data:image/png;base64,${readFileSync(path.join(ROOT, p)).toString('base64')}`;

console.log(`\nUji tanpa CDN — NaraVisi ${versi} dari ${path.relative(ROOT, zipArg ?? extensionDir)}`);
console.log(`  Resolver: semua host diblokir kecuali ${DATA_DIIZINKAN.join(', ')}, localhost`);
let sw;
try {
  sw = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 15000 });

  await langkah('Pemblokiran aktif: cdn.jsdelivr.net tidak dapat dihubungi dari extension', async () => {
    const r = await sw.evaluate(() => fetch('https://cdn.jsdelivr.net/npm/naravisi-uji-blokir/package.json').then(() => 'TERHUBUNG', (e) => `diblokir: ${e.message}`));
    assert.match(r, /^diblokir/, r);
    return r;
  });

  // [PF-06] Teks di gambar (OCR) — Tesseract.js: worker, inti WASM & data bahasa dari paket
  await langkah('PF-06 OCR Tesseract (ind+eng) berjalan dengan CDN diblokir', async () => {
    const dataUrl = await sw.evaluate(async () => {
      const c = new OffscreenCanvas(900, 220);
      const x = c.getContext('2d');
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, 900, 220);
      x.fillStyle = '#111111';
      x.font = '48px Arial, sans-serif';
      x.fillText('Selamat datang di perpustakaan', 40, 120);
      const buf = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
      let bin = '';
      for (const v of buf) bin += String.fromCharCode(v);
      return `data:image/png;base64,${btoa(bin)}`;
    });
    const r = await sw.evaluate((d) => globalThis.naraVisi.readTextImage({ dataUrl: d }), dataUrl);
    assert.match(String(r?.teks), /Selamat datang di perpustakaan/i, JSON.stringify(r));
    return `teks: "${r.teks}" (muat ${r.muatMs} ms, baca ${r.ms} ms)`;
  });

  // [PF-05] Deteksi objek lokal — MediaPipe vision_bundle.mjs + vision_wasm_internal.wasm + model .tflite dari paket
  await langkah('PF-05 deteksi objek MediaPipe berjalan dengan CDN diblokir (foto contoh pf05)', async () => {
    const ringkas = [];
    for (const f of ['rambu-stop', 'jam-dinding', 'sepeda', 'lampu-lalu-lintas']) {
      const r = await sw.evaluate((d) => globalThis.naraVisi.detectImage({ dataUrl: d }), dataUrlBerkas(`examples/gambar/pf05/${f}.png`));
      assert.ok(Array.isArray(r?.objek), JSON.stringify(r));
      ringkas.push(`${f}: ${r.objek.map((o) => o.nama).join(', ') || '(tidak ada)'}`);
    }
    assert.ok(ringkas.some((s) => !s.endsWith('(tidak ada)')), `tidak ada objek terdeteksi sama sekali: ${ringkas.join('; ')}`);
    return ringkas.join('; ');
  });

  // [PF-10] Florence-2 offline — Transformers.js + ORT WASM dari paket; bobot dari huggingface.co (DATA, setelah izin)
  if (denganFlorence) {
    await langkah('PF-10 Florence-2: unduh bobot (DATA dari huggingface.co) lalu deskripsi offline, CDN diblokir', async () => {
      const unduh = await sw.evaluate(() => globalThis.naraVisi.modelOffline({ aksi: 'unduh', paket: 'florence' }));
      assert.equal(unduh.ok, true, JSON.stringify(unduh));
      const r = await sw.evaluate((d) => chrome.runtime.sendMessage({ target: 'offscreen', type: 'NV_FLORENCE_DESKRIPSI', dataUrl: d }),
        dataUrlBerkas('examples/gambar/foto-pantai.png'));
      assert.equal(r?.ok, true, JSON.stringify(r));
      assert.ok(r.data.teks.length > 10, JSON.stringify(r.data));
      return `perangkat ${r.data.perangkat}, muat ${r.data.muatMs} ms, inferensi ${r.data.ms} ms — "${r.data.teks.slice(0, 160)}"`;
    });
  } else {
    console.log('  - PF-10 Florence-2 dilewati (--tanpa-florence)');
  }
} finally {
  await context.close(); // net-log ditulis lengkap saat browser ditutup
}

// --- Seluruh permintaan jaringan browser (termasuk service worker, offscreen, worker) dari net-log ---
await langkah('Net-log: tidak ada permintaan ke CDN kode; permintaan extension hanya ke data model & localhost', async () => {
  // Setiap URL_REQUEST dikelompokkan per sumber: URL (termasuk pengalihan) + initiator (origin yang memicu).
  const j = JSON.parse(readFileSync(netLog, 'utf8'));
  const jenis = Object.fromEntries(Object.entries(j.constants.logEventTypes).map(([k, v]) => [v, k]));
  const sumberUrlRequest = j.constants.logSourceType.URL_REQUEST;
  const req = new Map();
  for (const e of j.events) {
    if (e.source.type !== sumberUrlRequest || !e.params) continue;
    const r = req.get(e.source.id) ?? { url: [], initiator: null };
    if (e.params.url) r.url.push(e.params.url);
    if (e.params.location) r.url.push(e.params.location);
    if (jenis[e.type] === 'URL_REQUEST_START_JOB' && e.params.initiator) r.initiator ??= e.params.initiator;
    req.set(e.source.id, r);
  }
  const semua = [...req.values()].flatMap((r) => r.url.map((u) => ({ u, initiator: r.initiator })))
    .filter(({ u }) => /^https?:/.test(u) && !u.includes(PENANDA_UJI));
  const host = (u) => new URL(u).hostname;
  const cdn = semua.filter(({ u }) => CDN_KODE.some((c) => host(u) === c || host(u).endsWith(`.${c}`)));
  const dariExtension = semua.filter(({ initiator }) => String(initiator).startsWith('chrome-extension://'));
  const terlarang = dariExtension.filter(({ u }) => !hostDiizinkan(host(u)));
  const browser = [...new Set(semua.filter(({ initiator }) => !String(initiator).startsWith('chrome-extension://')).map(({ u }) => host(u)))];
  assert.deepEqual(cdn.map(({ u }) => u), [], 'permintaan ke CDN kode');
  assert.deepEqual(terlarang.map(({ u }) => u), [], 'permintaan extension ke host selain data model');
  const tally = {};
  for (const { u } of dariExtension) tally[host(u)] = (tally[host(u)] ?? 0) + 1;
  return `permintaan http(s) dari extension: ${Object.entries(tally).map(([h, n]) => `${h}×${n}`).join(', ') || '-'}; ` +
    `CDN: 0; lalu lintas Chromium sendiri (bukan extension): ${browser.join(', ') || '-'} (net-log: ${path.relative(ROOT, netLog)})`;
});

const gagal = hasil.filter((h) => !h.ok);
console.log(`\n${hasil.length - gagal.length}/${hasil.length} langkah lulus`);
process.exit(gagal.length ? 1 : 0);
