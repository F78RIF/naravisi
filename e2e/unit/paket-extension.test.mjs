// NaraVisi · e2e/unit/paket-extension.test.mjs
// Fungsi   : Tes scripts/paket_extension.py: paket Edge Add-ons (--toko) tanpa field "key", alamat API tertanam,
//            tanpa berkas tes/dokumen internal, versi sama dengan manifest; alamat http:// ditolak.
// Pemakaian: cd e2e && npm run test:unit   (dilewati bila extension/vendor belum diisi: npm run vendor)

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const VENDOR = path.join(ROOT, 'extension', 'vendor', 'mediapipe', 'vision_bundle.mjs');
const versi = JSON.parse(readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8')).version;
const python = process.platform === 'win32' ? 'python' : 'python3';
const jalan = (args) => spawnSync(python, ['-I', 'scripts/paket_extension.py', ...args], { cwd: ROOT, encoding: 'utf8' });

// Membaca isi ZIP dengan Python (Node tidak punya pembaca ZIP bawaan).
const PERIKSA = `
import json, re, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); names = z.namelist(); m = json.loads(z.read("manifest.json"))
cfg = z.read("shared/config.js").decode()
api = re.search(r"apiBase: '([^']+)'", cfg).group(1)
fitur = re.search(r"FITUR_MODEL_OFFLINE = (true|false);", cfg).group(1) == "true"
print(json.dumps({"key": "key" in m, "version": m["version"], "api": api, "fitur": fitur, "names": names, "host": m.get("host_permissions", []), "opsional": m.get("optional_host_permissions", [])}))
`;

test('paket Edge Add-ons (--toko): tanpa "key", API HF tertanam, tanpa tes/dokumen internal', { skip: !existsSync(VENDOR) && 'extension/vendor belum diisi' }, () => {
  const out = path.join(ROOT, 'dist', `naravisi-extension-${versi}-edge.zip`);
  rmSync(out, { force: true });
  const r = jalan(['--api', 'https://nama-naravisi.hf.space/', '--toko']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /ALLOWED_ORIGINS server: chrome-extension:\/\/<ID Edge>/);
  assert.match(r.stdout, /Audit   : kode jarak jauh BERSIH/); // TB-08: build --toko selalu diaudit
  const info = JSON.parse(spawnSync(python, ['-I', '-c', PERIKSA, out], { encoding: 'utf8' }).stdout);
  assert.equal(info.key, false);
  assert.equal(info.version, versi);
  assert.equal(info.api, 'https://nama-naravisi.hf.space/api/v1');
  assert.ok(info.names.includes('manifest.json'));
  const internal = info.names.filter((n) => !/LICEN[CS]E|OFL\.txt|NOTICE/i.test(n) && (/\.(md|map|ts)$|\.test\.|(^|\/)(tests?|examples?|contoh)\//i.test(n) || /^icons\/.*\.svg$/.test(n)));
  assert.deepEqual(internal, []);
  assert.equal(info.names.some((n) => /\.pem$|\.key$|\.env/.test(n)), false);
  // Blue Argon 1.2.3: paket toko selalu TANPA model offline (Transformers.js, pengunduh huggingface.co).
  assert.match(r.stdout, /Model   : TANPA model offline/);
  assert.deepEqual(info.names.filter((n) => n.startsWith('vendor/transformers/') ||
    ['offscreen/florence.js', 'offscreen/model-offline.js', 'shared/paket-model.js', 'pages/pengaturan-model.js'].includes(n)), []);
  assert.equal(info.fitur, false);
  // Izin host luas → tinjauan mendalam: di paket toko "<all_urls>" opsional (diminta saat pengguna menekan Setuju).
  assert.deepEqual(info.host, []);
  assert.ok(info.opsional.includes('<all_urls>'));
  assert.match(r.stdout, /Izin    : <all_urls> OPSIONAL/);
});

test('alamat http:// (bukan localhost) ditolak; --toko bersama --key ditolak', { skip: !existsSync(VENDOR) && 'extension/vendor belum diisi' }, () => {
  const r = jalan(['--api', 'http://nama-naravisi.hf.space', '--toko']);
  assert.notEqual(r.status, 0);
  assert.match(r.stdout + r.stderr, /harus diawali https:\/\//);
  const k = jalan(['--api', 'https://nama-naravisi.hf.space', '--toko', '--key', 'tidak-ada.pem']);
  assert.notEqual(k.status, 0);
  assert.match(k.stdout, /--toko tidak memakai --key/);
});
