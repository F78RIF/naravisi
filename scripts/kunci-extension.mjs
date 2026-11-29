// NaraVisi · scripts/kunci-extension.mjs
// Fungsi   : Kunci extension agar ID extension TETAP (sama di setiap build & laptop), sehingga ALLOWED_ORIGINS server
//            (chrome-extension://<ID>) tidak perlu diubah setiap rilis.
//              buat --out <berkas.pem>   membuat kunci RSA 2048 baru (PKCS#8 PEM) DI LUAR repo, izin 600, lalu mencetak ID
//              id   --key <berkas.pem>   mencetak ID extension dari kunci yang ada
//              json --key <berkas.pem>   (dipakai paket_extension.py) mencetak {"key": "<base64 publik>", "id": "<ID>"}
//            Kunci PRIVAT tidak pernah dicetak dan tidak boleh masuk git (.gitignore: *.pem). Yang masuk manifest hanya
//            kunci PUBLIK (field "key"), yang memang aman untuk dibagikan.
// Terkait  : scripts/paket_extension.py, docs/PASANG_EXTENSION.md, deploy/README.md
// Pemakaian: node scripts/kunci-extension.mjs buat --out "$HOME/naravisi-rahasia/naravisi-extension.pem"
//            node scripts/kunci-extension.mjs id --key "$HOME/naravisi-rahasia/naravisi-extension.pem"
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function arg(nama) {
  const i = process.argv.indexOf(nama);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function keluar(pesan) {
  console.error(pesan);
  process.exit(1);
}

/** Kunci publik DER (SubjectPublicKeyInfo) → ID extension: SHA-256, 32 heksa pertama, 0-f dipetakan ke a-p. */
export function idDariPublik(derPublik) {
  const hex = createHash('sha256').update(derPublik).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode('a'.charCodeAt(0) + parseInt(c, 16))).join('');
}

function bacaKunci(file) {
  if (!file) keluar('Sebutkan --key <berkas.pem> (atau variabel NARAVISI_EXTENSION_KEY).');
  if (!existsSync(file)) keluar(`Kunci tidak ditemukan: ${file}`);
  const privat = createPrivateKey(readFileSync(file));
  const der = createPublicKey(privat).export({ type: 'spki', format: 'der' });
  return { key: der.toString('base64'), id: idDariPublik(der) };
}

function diDalamRepo(file) {
  const rel = path.relative(REPO, path.resolve(file));
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

const perintah = process.argv[2];
if (perintah === 'buat') {
  const out = arg('--out');
  if (!out) keluar('Sebutkan --out <berkas.pem> di LUAR folder repo, mis. --out "%USERPROFILE%\\naravisi-rahasia\\naravisi-extension.pem".');
  if (diDalamRepo(out)) keluar(`Ditolak: ${out} berada di dalam repo. Simpan kunci di luar repo agar tidak ter-commit.`);
  if (existsSync(out)) keluar(`Ditolak: ${out} sudah ada. Kunci lama dipakai terus (menggantinya mengubah ID extension).`);
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  writeFileSync(out, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  try {
    chmodSync(out, 0o600);
  } catch {
    // Windows: izin diatur lewat ACL folder pengguna.
  }
  const { id } = bacaKunci(out);
  console.log(`Kunci dibuat : ${path.resolve(out)}`);
  console.log(`ID extension : ${id}`);
  console.log(`ALLOWED_ORIGINS=chrome-extension://${id}`);
  console.log('Cadangkan berkas kunci ini (mis. pengelola kata sandi / flashdisk terenkripsi). Jangan di-commit atau dibagikan.');
} else if (perintah === 'id' || perintah === 'json') {
  const info = bacaKunci(arg('--key') || process.env.NARAVISI_EXTENSION_KEY);
  if (perintah === 'json') console.log(JSON.stringify(info));
  else {
    console.log(`ID extension : ${info.id}`);
    console.log(`ALLOWED_ORIGINS=chrome-extension://${info.id}`);
  }
} else {
  keluar('Pemakaian: node scripts/kunci-extension.mjs buat --out <berkas.pem> | id --key <berkas.pem>');
}
