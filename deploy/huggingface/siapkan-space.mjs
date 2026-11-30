// NaraVisi · deploy/huggingface/siapkan-space.mjs
// Fungsi   : Menyusun folder repo Space Hugging Face (dist/hf-space/) dari kode repo ini: Dockerfile, README (front matter
//            sdk: docker, app_port: 7860), deploy/huggingface/start.sh, backend & ai-service tanpa tes, node_modules, .env,
//            atau data lokal.
// Pemakaian: npm run hf:siapkan            (dari akar repo)
//            lalu ikuti petunjuk yang dicetak (git init + push ke remote Space milik Anda sendiri).
// Terkait  : deploy/huggingface/Dockerfile, deploy/huggingface/README.md, docs/DEPLOY_GRATIS.md
//
// Skrip ini TIDAK menjalankan git dan tidak mengubah remote repo GitHub. Folder hasil berada di dist/ (di-.gitignore).

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HERE = path.join(ROOT, 'deploy', 'huggingface');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'hf-space'));

// Yang disalin: [sumber relatif repo, tujuan relatif Space]
const SALIN = [
  ['backend/package.json', 'backend/package.json'],
  ['backend/package-lock.json', 'backend/package-lock.json'],
  ['backend/src', 'backend/src'],
  ['backend/public', 'backend/public'],
  ['backend/scripts', 'backend/scripts'],
  ['ai-service/requirements.txt', 'ai-service/requirements.txt'],
  ['ai-service/app', 'ai-service/app'],
  ['ai-service/eval/data', 'ai-service/eval/data'],
];
// Tidak pernah ikut ke Space (rahasia, cache, data lokal, dataset gambar).
const TOLAK = /(^|[\\/])(\.env(\..*)?|.*\.env|node_modules|__pycache__|\.pytest_cache|\.venv|data[\\/].*\.sqlite|images|predictions|.*\.pem|.*\.key)$/i;

const lf = (s) => s.replace(/\r\n/g, '\n');

if (!OUT.startsWith(path.join(ROOT, 'dist')) && !process.env.NARAVISI_HF_OUT_BEBAS) {
  console.error(`GAGAL: folder tujuan harus di dalam dist/ (didapat ${OUT}).`);
  process.exit(1);
}
// Isi lama dihapus, kecuali .git (repo Space yang sudah Anda hubungkan tetap utuh).
if (existsSync(OUT)) {
  for (const name of readdirSync(OUT)) if (name !== '.git') rmSync(path.join(OUT, name), { recursive: true, force: true });
}
mkdirSync(OUT, { recursive: true });

let jumlah = 0;
for (const [src, dst] of SALIN) {
  const from = path.join(ROOT, src);
  if (!existsSync(from)) {
    console.error(`GAGAL: ${src} tidak ditemukan.`);
    process.exit(1);
  }
  cpSync(from, path.join(OUT, dst), {
    recursive: true,
    filter: (p) => {
      const ok = !TOLAK.test(path.relative(ROOT, p));
      if (ok && statSync(p).isFile()) jumlah += 1;
      return ok;
    },
  });
}
// Berkas Space: akhir baris LF (start.sh dijalankan bash di Linux).
for (const name of ['Dockerfile', 'README.md']) {
  writeFileSync(path.join(OUT, name), lf(readFileSync(path.join(HERE, name), 'utf8')));
  jumlah += 1;
}
// start.sh di jalur yang sama seperti di repo (Dockerfile menyalin deploy/huggingface/start.sh).
mkdirSync(path.join(OUT, 'deploy', 'huggingface'), { recursive: true });
writeFileSync(path.join(OUT, 'deploy', 'huggingface', 'start.sh'), lf(readFileSync(path.join(HERE, 'start.sh'), 'utf8')), { mode: 0o755 });
jumlah += 1;
writeFileSync(path.join(OUT, '.gitattributes'), '* text=auto eol=lf\n*.png binary\n*.jpg binary\n*.woff2 binary\n');
writeFileSync(path.join(OUT, '.dockerignore'), '.git\n**/node_modules\n**/.env\n**/*.env\n**/__pycache__\n');

// Pemeriksaan terakhir: tidak ada .env / kunci yang ikut.
const semua = [];
const telusuri = (d) => {
  for (const n of readdirSync(d)) {
    if (n === '.git') continue;
    const p = path.join(d, n);
    if (statSync(p).isDirectory()) telusuri(p);
    else semua.push(path.relative(OUT, p).replace(/\\/g, '/'));
  }
};
telusuri(OUT);
const bocor = semua.filter((f) => /(^|\/)\.env|\.pem$|\.key$/i.test(f) && f !== '.gitattributes');
if (bocor.length) {
  console.error(`GAGAL: berkas rahasia ikut tersalin: ${bocor.join(', ')}`);
  process.exit(1);
}

const rel = path.relative(ROOT, OUT).replace(/\\/g, '/');
console.log(`Folder Space siap: ${rel} (${semua.length} berkas)`);
console.log('\nUnggah ke Space Anda (dijalankan SENDIRI; ganti NAMA-AKUN dan NAMA-SPACE):');
console.log(`  cd ${rel}`);
console.log('  git init -b main                      # sekali saja');
console.log('  git remote add space https://huggingface.co/spaces/NAMA-AKUN/NAMA-SPACE   # sekali saja');
console.log('  git add -A && git commit -m "Perbarui server NaraVisi"');
console.log('  git push space main                   # minta username HF + token akses (izin write)');
console.log('\nRahasia TIDAK ikut diunggah: isi di Settings → Variables and secrets Space (docs/DEPLOY_GRATIS.md).');
