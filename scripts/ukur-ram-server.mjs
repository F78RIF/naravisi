// NaraVisi · scripts/ukur-ram-server.mjs
// Fungsi   : Mengukur pemakaian RAM server (backend Node.js + ai-service Python, BLIP MATI) saat idle dan selama SATU
//            permintaan deskripsi (Gemini), untuk memastikan muat di Back4app Free (256 MB; target < 230 MB = 90%) — juga Render (512 MB).
// Kebutuhan: RNF (deploy Back4app/Render), docs/DEPLOY_GRATIS.md
// Terkait  : render.yaml, deploy/huggingface/Dockerfile, deploy/huggingface/start.sh, docs/testing/LAMPIRAN/pemeriksaan-render/
//
// Dua mode:
//   node scripts/ukur-ram-server.mjs --lokal [--out berkas.txt]
//       Menjalankan ai-service (.venv, 127.0.0.1:8100) + backend (port 3100, backend/.env + MySQL lokal) sebagai proses
//       biasa dengan pengaturan yang SAMA seperti image (uvicorn 1 worker, NODE_OPTIONS & MALLOC_ARENA_MAX dari Dockerfile),
//       lalu menjumlahkan memori seluruh pohon prosesnya (Windows: working set; Linux/macOS: RSS).
//   node scripts/ukur-ram-server.mjs --docker <nama-kontainer> --url http://localhost:7860 [--out berkas.txt]
//       Kontainer sudah berjalan (docker run ...): memori diambil dari `docker stats` (angka yang dipakai Render).
// Akun uji sementara (ukur-ram-<waktu>@uji.id) dibuat lewat API lalu DIHAPUS lagi (DELETE /me). Satu deskripsi = satu
// panggilan Gemini sungguhan. Isi .env tidak pernah dicetak.

import { execFile, spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def = null) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const MODE_DOCKER = opt('--docker');
const OUT = opt('--out');
const IDLE_MS = Number(opt('--idle-detik', '20')) * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MB = (b) => Math.round(b / 1048576);

// Pengaturan memori image (harus sama dengan deploy/huggingface/Dockerfile).
const dockerfile = readFileSync(path.join(ROOT, 'deploy/huggingface/Dockerfile'), 'utf8');
const NODE_OPTIONS = /NODE_OPTIONS="([^"]+)"/.exec(dockerfile)?.[1] ?? '';
const MALLOC_ARENA_MAX = /MALLOC_ARENA_MAX=(\d+)/.exec(dockerfile)?.[1] ?? '';

const procs = [];
function mulai(cmd, argv, { cwd, env }) {
  const p = spawn(cmd, argv, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  p.stdout.on('data', () => {});
  let err = '';
  p.stderr.on('data', (d) => {
    err = (err + d).slice(-2000);
  });
  p.errTail = () => err;
  procs.push(p);
  return p;
}
function hentikanSemua() {
  for (const p of procs) {
    if (p.exitCode !== null) continue;
    if (process.platform === 'win32') spawn('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else p.kill('SIGTERM');
  }
}
process.on('exit', hentikanSemua);
process.on('SIGINT', () => process.exit(130));

async function tunggu(url, ms = 90000) {
  const batas = Date.now() + ms;
  while (Date.now() < batas) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (r.ok) return r.json();
    } catch {
      // belum siap
    }
    await sleep(500);
  }
  throw new Error(`${url} tidak menjawab dalam ${ms / 1000} detik`);
}

// --- Pengambil sampel memori ---------------------------------------------------------------------------------------
/** Windows: satu proses PowerShell berulang mencetak "pid nama workingset" seluruh pohon proses root setiap 250 ms. */
function samplerWindows(rootPids) {
  const ps = `
$roots = @(${rootPids.join(',')})
while ($true) {
  $all = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name,WorkingSetSize
  $set = New-Object 'System.Collections.Generic.HashSet[int]'
  foreach ($r in $roots) { [void]$set.Add($r) }
  do { $n = $set.Count; foreach ($p in $all) { if ($set.Contains([int]$p.ParentProcessId)) { [void]$set.Add([int]$p.ProcessId) } } } while ($set.Count -ne $n)
  $baris = foreach ($p in $all) { if ($set.Contains([int]$p.ProcessId)) { "$($p.ProcessId):$($p.Name):$($p.WorkingSetSize)" } }
  [Console]::Out.WriteLine(($baris -join ';'))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 250
}`;
  const p = spawn('powershell', ['-NoProfile', '-Command', ps], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  procs.push(p);
  let buf = '';
  const s = { last: null, onSample: null };
  p.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const rinci = line.split(';').map((x) => {
        const [pid, nama, ws] = x.split(':');
        return { pid: Number(pid), nama, bytes: Number(ws) };
      });
      s.last = { total: rinci.reduce((a, b) => a + b.bytes, 0), rinci };
      s.onSample?.(s.last);
    }
  });
  return s;
}

/** Linux/macOS: RSS pohon proses lewat `ps` setiap 250 ms. */
function samplerPs(rootPids) {
  const s = { last: null, onSample: null };
  const t = setInterval(async () => {
    try {
      const { stdout } = await run('ps', ['-eo', 'pid=,ppid=,rss=,comm=']);
      const rows = stdout.trim().split('\n').map((l) => l.trim().split(/\s+/)).map(([pid, ppid, rss, ...c]) => ({ pid: +pid, ppid: +ppid, bytes: rss * 1024, nama: c.join(' ') }));
      const set = new Set(rootPids);
      let n;
      do {
        n = set.size;
        for (const r of rows) if (set.has(r.ppid)) set.add(r.pid);
      } while (set.size !== n);
      const rinci = rows.filter((r) => set.has(r.pid));
      s.last = { total: rinci.reduce((a, b) => a + b.bytes, 0), rinci };
      s.onSample?.(s.last);
    } catch {
      // abaikan satu sampel
    }
  }, 250);
  t.unref();
  return s;
}

/** docker stats: "123.4MiB / 512MiB" → byte. Satu sampel ±1–2 dtk (docker stats lambat). */
function samplerDocker(nama) {
  const s = { last: null, onSample: null, aktif: true };
  const satuan = { B: 1, KiB: 1024, MiB: 1048576, GiB: 1073741824, kB: 1000, MB: 1e6, GB: 1e9 };
  (async () => {
    while (s.aktif) {
      try {
        const { stdout } = await run('docker', ['stats', '--no-stream', '--format', '{{.MemUsage}}', nama]);
        const m = /([\d.]+)\s*([KMG]?i?B)/.exec(stdout);
        if (m) {
          s.last = { total: Number(m[1]) * (satuan[m[2]] ?? 1), rinci: [{ pid: 0, nama: `kontainer ${nama}`, bytes: Number(m[1]) * (satuan[m[2]] ?? 1) }] };
          s.onSample?.(s.last);
        }
      } catch {
        await sleep(500);
      }
    }
  })();
  return s;
}

async function puncakSelama(sampler, fn) {
  let puncak = sampler.last;
  sampler.onSample = (x) => {
    if (!puncak || x.total > puncak.total) puncak = x;
  };
  const hasil = await fn();
  await sleep(600); // satu-dua sampel setelah selesai
  sampler.onSample = null;
  return { puncak, hasil };
}

// --- Jalankan ------------------------------------------------------------------------------------------------------
let base;
let sampler;
const keterangan = [];
if (MODE_DOCKER) {
  base = `${(opt('--url') || 'http://localhost:7860').replace(/\/+$/, '')}/api/v1`;
  keterangan.push(`Mode: docker stats kontainer "${MODE_DOCKER}" (${base}).`);
  await tunggu(`${base}/health`);
  sampler = samplerDocker(MODE_DOCKER);
} else {
  const AI_PORT = 8100;
  const BE_PORT = 3100;
  const py = process.platform === 'win32' ? path.join(ROOT, 'ai-service/.venv/Scripts/python.exe') : path.join(ROOT, 'ai-service/.venv/bin/python');
  const ai = mulai(py, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(AI_PORT), '--workers', '1', '--no-access-log'], {
    cwd: path.join(ROOT, 'ai-service'),
    // Sama seperti image tanpa BLIP: Gemini utama, tanpa cadangan lokal. Kunci Gemini dibaca dari ai-service/.env.
    env: { CAPTION_PROVIDER: 'gemini', FALLBACK_PROVIDER: 'none', ENABLE_BLIP_FALLBACK: 'false', PYTHONUNBUFFERED: '1', MALLOC_ARENA_MAX },
  });
  await tunggu(`http://127.0.0.1:${AI_PORT}/health`).catch((e) => {
    throw new Error(`${e.message}\n${ai.errTail()}`);
  });
  const be = mulai(process.execPath, ['--env-file-if-exists=.env', 'src/server.js'], {
    cwd: path.join(ROOT, 'backend'),
    env: { PORT: String(BE_PORT), AI_SERVICE_URL: `http://127.0.0.1:${AI_PORT}`, NODE_OPTIONS, MALLOC_ARENA_MAX },
  });
  base = `http://127.0.0.1:${BE_PORT}/api/v1`;
  await tunggu(`${base}/health`).catch((e) => {
    throw new Error(`${e.message}\n${be.errTail()}`);
  });
  keterangan.push(
    `Mode: proses lokal ${os.type()} ${os.release()} (${process.platform}), Node ${process.version}; memori = ${process.platform === 'win32' ? 'working set' : 'RSS'} seluruh pohon proses.`,
    `ai-service: uvicorn --workers 1, CAPTION_PROVIDER=gemini, FALLBACK_PROVIDER=none, ENABLE_BLIP_FALLBACK=false.`,
    `backend   : NODE_OPTIONS="${NODE_OPTIONS}", MALLOC_ARENA_MAX=${MALLOC_ARENA_MAX || '(tidak diatur)'}.`,
  );
  const roots = [ai.pid, be.pid];
  sampler = process.platform === 'win32' ? samplerWindows(roots) : samplerPs(roots);
}

const health = await (await fetch(`${base}/health`)).json();
keterangan.push(`/health: status=${health.status}, ai.ok=${health.ai?.ok}, provider=${health.ai?.provider ?? '-'}, fallback_ready=${health.ai?.fallback_ready ?? '-'}.`);

// Idle: biarkan proses tenang, ambil puncak selama IDLE_MS.
await sleep(3000);
const idle = await puncakSelama(sampler, () => sleep(IDLE_MS));

// Satu permintaan deskripsi dengan akun sementara.
const email = `ukur-ram-${Date.now()}@uji.id`;
const sandi = `ukur-${Math.random().toString(36).slice(2)}A1`;
const reg = await (await fetch(`${base}/auth/register`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ nama: 'Ukur RAM', email, kata_sandi: sandi }),
})).json();
if (!reg.token) throw new Error(`registrasi akun uji gagal: ${JSON.stringify(reg.error ?? reg)}`);
const auth = { authorization: `Bearer ${reg.token}`, 'content-type': 'application/json' };
const gambar = readFileSync(path.join(ROOT, 'ai-service/eval/data/images/img-0001.jpg'));
const t0 = Date.now();
const desk = await puncakSelama(sampler, async () => {
  const r = await fetch(`${base}/descriptions`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ image_base64: gambar.toString('base64'), page_url: 'https://contoh.id/', lang: 'id' }),
  });
  return { status: r.status, data: await r.json().catch(() => null) };
});
const lama = Date.now() - t0;
const hapus = await fetch(`${base}/me`, { method: 'DELETE', headers: auth, body: JSON.stringify({ konfirmasi: 'HAPUS', kata_sandi: sandi }) });
const sesudah = await puncakSelama(sampler, () => sleep(3000));

const rinci = (x) => (x?.rinci ?? []).map((r) => `${r.nama}#${r.pid}=${MB(r.bytes)} MB`).join(', ');
const ok = desk.hasil.status === 200 || desk.hasil.status === 201;
const lines = [
  `Pengukuran RAM server NaraVisi — ${new Date().toISOString()}`,
  ...keterangan,
  `Gambar uji: ai-service/eval/data/images/img-0001.jpg (${Math.round(gambar.length / 1024)} KB).`,
  '',
  `Idle (puncak ${IDLE_MS / 1000} dtk)          : ${MB(idle.puncak?.total ?? 0)} MB   [${rinci(idle.puncak)}]`,
  `Selama 1 deskripsi (puncak)    : ${MB(desk.puncak?.total ?? 0)} MB   [${rinci(desk.puncak)}]`,
  `Sesudah deskripsi (puncak 3 dtk): ${MB(sesudah.puncak?.total ?? 0)} MB`,
  `Deskripsi: HTTP ${desk.hasil.status}, ${lama} ms, provider=${desk.hasil.data?.provider ?? desk.hasil.data?.sumber ?? '-'}${ok ? '' : `, galat=${desk.hasil.data?.error?.code ?? '?'}`}`,
  `Akun uji dihapus: HTTP ${hapus.status}`,
  `Target Back4app Free (256 MB): < 230 MB → ${Math.max(idle.puncak?.total ?? 0, desk.puncak?.total ?? 0) < 230 * 1048576 ? 'LULUS' : 'MELEBIHI'}`,
  `Target Render Free (512 MB): < 450 MB → ${Math.max(idle.puncak?.total ?? 0, desk.puncak?.total ?? 0) < 450 * 1048576 ? 'LULUS' : 'MELEBIHI'}`,
];
const teks = lines.join('\n') + '\n';
process.stdout.write(teks);
if (OUT) {
  mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
  writeFileSync(OUT, teks);
}
if (sampler.aktif) sampler.aktif = false;
hentikanSemua();
process.exit(ok ? 0 : 1);
