// NaraVisi · e2e/unit/audit-remote-code.test.mjs
// Fungsi   : Tes scripts/audit-remote-code.mjs (TB-08): paket dengan CDN kode / import jarak jauh / eval di kode sendiri /
//            CSP longgar / "key" di paket toko → GAGAL; DATA (huggingface.co, API) & tautan dokumen → boleh; pembaca ZIP
//            bawaan membaca ZIP buatan Python; folder extension saat ini BERSIH.
// Pemakaian: cd e2e && npm run test:unit

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { audit, auditJalur, bacaZip } from '../../scripts/audit-remote-code.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const adaVendor = existsSync(path.join(ROOT, 'extension', 'vendor', 'transformers', 'transformers.min.js'));
const MANIFEST = { manifest_version: 3, version: '9.9.9', background: { service_worker: 'background.js' },
  content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';" } };

/** Paket tiruan: { nama: isi } → Map nama → () => Buffer (bentuk yang dipakai audit()). */
function paket(isi, manifest = MANIFEST) {
  const semua = { 'manifest.json': JSON.stringify(manifest), 'background.js': '// sw', ...isi };
  return new Map(Object.entries(semua).map(([k, v]) => [k, () => Buffer.from(v)]));
}

const DENGAN_MODEL = {
  'shared/config.js': "export const D = { apiBase: 'https://naravisi.vercel.app/api/v1', };",
  'offscreen/model-offline.js': "T.env.remoteHost = 'https://huggingface.co/';",
  'shared/icons.js': "const NS = 'http://www.w3.org/2000/svg';",
  'vendor/transformers/transformers.min.js': 'throw Error("lihat https://github.com/huggingface/transformers.js/issues/new/choose");new Function("a","return a")',
};

test('paket ZIP Releases bersih: DATA huggingface.co, alamat API, xmlns & tautan dokumen boleh', () => {
  const h = audit(paket(DENGAN_MODEL), { toko: false });
  assert.deepEqual(h.gagal, []);
  assert.equal(h.api, 'https://naravisi.vercel.app/api/v1');
  assert.ok(h.url.some((u) => u.kategori === 'DATA' && u.url === 'https://huggingface.co/'));
  // new Function di pustaka pihak ketiga dicatat (emscripten/embind), tetapi bukan kode jarak jauh.
  assert.ok(h.dinamis.some((d) => d.pola === 'new Function(' && !d.gagal));
});

test('paket toko: Transformers.js, pengunduh model, atau sebutan huggingface.co → GAGAL (Blue Argon 1.2.3)', () => {
  const g = audit(paket(DENGAN_MODEL), { toko: true }).gagal.join('\n');
  assert.match(g, /model offline \(paket toko\)/);
  assert.match(g, /huggingface\.co \(paket toko\): masih disebut di .*offscreen\/model-offline\.js/);
  assert.match(audit(paket({ 'shared/x.js': '// unduh dari hf.co' }), { toko: true }).gagal.join('\n'), /huggingface\.co \(paket toko\)/);
  // "Hugging Face" (nama penyedia cloud server, dengan spasi) bukan alamat unduhan → boleh.
  const bersih = audit(paket({ 'shared/config.js': "export const D = { apiBase: 'https://naravisi.vercel.app/api/v1', };",
    'pages/p.js': "'cadangan AI cloud OpenRouter atau Hugging Face'" }), { toko: true });
  assert.deepEqual(bersih.gagal, []);
});

test('paket toko: izin host luas wajib (host_permissions / content_scripts) → GAGAL; opsional → boleh', () => {
  const cfg = { 'shared/config.js': "export const D = { apiBase: 'https://naravisi.vercel.app/api/v1', };" };
  for (const m of [{ ...MANIFEST, host_permissions: ['<all_urls>'] }, { ...MANIFEST, host_permissions: ['*://*/*'] },
    { ...MANIFEST, content_scripts: [{ matches: ['https://*/*'], js: ['background.js'] }] }]) {
    assert.match(audit(paket(cfg, m), { toko: true }).gagal.join('\n'), /izin host luas \(paket toko\)/);
  }
  assert.deepEqual(audit(paket(cfg, { ...MANIFEST, optional_host_permissions: ['<all_urls>'] }), { toko: true }).gagal, []);
  assert.deepEqual(audit(paket(cfg, { ...MANIFEST, host_permissions: ['<all_urls>'] }), { toko: false }).gagal, []); // ZIP Releases
});

test('berkas terkompresi di dalam paket (.gz/.zip/...) → GAGAL (Edge Add-ons 1.2.5 menolak)', () => {
  for (const nama of ['vendor/tessdata/ind.traineddata.gz', 'data/x.zip', 'a/b.br']) {
    assert.match(audit(paket({ [nama]: 'x' })).gagal.join('\n'), /berkas terkompresi di dalam paket/, nama);
  }
  assert.deepEqual(audit(paket({ 'vendor/tessdata/ind.traineddata': 'x' })).gagal, []);
  // ZIP tertanam di berkas biner (ZIP labels.txt di ujung .tflite MediaPipe) → GAGAL
  const tflite = Buffer.concat([Buffer.from('xxxxTFL3'), Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('labels.txt')]);
  const isi = paket({});
  isi.set('vendor/models/m.tflite', () => tflite);
  assert.match(audit(isi).gagal.join('\n'), /berkas terkompresi di dalam paket/);
});

test('CDN kode (jsDelivr/unpkg/esm.sh), URL .js/.wasm luar, dan nama host CDN tanpa skema → GAGAL', () => {
  for (const isi of [
    'w="https://cdn.jsdelivr.net/npm/tesseract.js@v7/dist/worker.min.js"',
    'import x from "https://esm.sh/react";',
    'p=`https://unpkg.com/onnxruntime-web@1/dist/`',
    'u="https://contoh.dev/lib/ort.wasm"',
    'h="cdn.jsdelivr.net"+"/npm/x"',
  ]) {
    const h = audit(paket({ 'vendor/lib.js': isi }));
    assert.ok(h.gagal.length > 0, isi);
    assert.ok(h.gagal.some((g) => /^KODE/.test(g)), `${isi} → ${h.gagal}`);
  }
});

test('import()/importScripts()/new Worker()/<script src> ke http(s) → GAGAL; eval & new Function di kode sendiri → GAGAL', () => {
  const kasus = {
    'offscreen/a.js': 'await import("https://contoh.dev/m.mjs")',
    'vendor/w.js': 'importScripts("https://contoh.dev/w.js")',
    'vendor/x.js': 'new Worker("//contoh.dev/w.js")',
    'pages/p.html': '<script src="https://contoh.dev/a.js"></script>',
    'shared/e.js': 'const f = eval(teks);',
    'shared/f.js': 'const g = new Function("return 1");',
  };
  for (const [nama, isi] of Object.entries(kasus)) {
    const h = audit(paket({ [nama]: isi }));
    assert.ok(h.gagal.some((g) => g.includes(nama)), `${nama}: ${h.gagal}`);
  }
});

test('URL yang belum diklasifikasi → GAGAL (harus ditinjau dulu)', () => {
  const h = audit(paket({ 'shared/x.js': 'fetch("https://pelacak.contoh.com/kumpul")' }));
  assert.match(h.gagal.join('\n'), /TIDAK DIKENAL: https:\/\/pelacak\.contoh\.com\/kumpul/);
});

test('manifest: CSP dengan sumber skrip luar / unsafe-eval → GAGAL; paket toko dengan "key" → GAGAL', () => {
  const longgar = { ...MANIFEST, content_security_policy: { extension_pages: "script-src 'self' https://cdn.jsdelivr.net 'unsafe-eval'; object-src 'self'" } };
  assert.match(audit(paket({}, longgar)).gagal.join('\n'), /sumber skrip tidak diizinkan: https:\/\/cdn\.jsdelivr\.net 'unsafe-eval'/);
  const berkunci = { ...MANIFEST, key: 'MIIB...' };
  assert.match(audit(paket({}, berkunci), { toko: true }).gagal.join('\n'), /field "key"/);
  assert.deepEqual(audit(paket({}, berkunci), { toko: false }).gagal, []); // ZIP Releases boleh ber-key
});

test('folder extension saat ini BERSIH (setelah `npm run vendor` + tambalan)', { skip: !adaVendor && 'extension/vendor belum diisi' }, () => {
  const h = auditJalur(path.join(ROOT, 'extension'));
  assert.deepEqual(h.gagal, []);
  assert.equal(h.url.filter((u) => u.kategori === 'KODE').length, 0);
});

test('pembaca ZIP bawaan membaca ZIP buatan Python (deflate & stored)', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'nv-zip-'));
  try {
    const zip = path.join(dir, 'uji.zip');
    const py = process.platform === 'win32' ? 'python' : 'python3';
    const r = spawnSync(py, ['-I', '-c', `
import zipfile, sys
with zipfile.ZipFile(sys.argv[1], "w") as z:
    z.writestr("manifest.json", '{"manifest_version":3,"version":"1.0.0"}', compress_type=zipfile.ZIP_DEFLATED)
    z.writestr("a/b.js", "x=1;" * 200, compress_type=zipfile.ZIP_STORED)
`, zip], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const isi = bacaZip(readFileSync(zip));
    assert.deepEqual([...isi.keys()].sort(), ['a/b.js', 'manifest.json']);
    assert.equal(isi.get('a/b.js')().toString(), 'x=1;'.repeat(200));
    assert.equal(JSON.parse(isi.get('manifest.json')()).version, '1.0.0');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
