<#
.SYNOPSIS
  SERVER TETAP UNTUK PENGUJI: menjalankan server NaraVisi di laptop ini dan membukanya ke internet lewat ngrok dengan
  DOMAIN TETAP (Back4app Free hanya memberi alamat sementara sekitar 60 menit; lihat docs/DEPLOY_GRATIS.md bagian 15).

.DESCRIPTION
  Dijalankan sesuai jadwal uji. Urutan:
    MySQL lokal -> layanan AI (127.0.0.1:8000) -> backend (port 3000, PUBLIC_URL = domain ngrok, TRUST_PROXY=1) -> ngrok.
  Karena domain ngrok tetap, PUBLIC_URL sudah diketahui sebelum backend start, dan alamat di extension tidak berganti.

  Setiap layanan dibuka di jendela PowerShell sendiri agar lognya terlihat. Nomor proses dicatat di
  %TEMP%\naravisi-ngrok\proses.json agar scripts\stop-online-ngrok.ps1 bisa menghentikan semuanya.
  Berkas .env TIDAK diubah atau ditampilkan isinya (hanya baris DB_DRIVER dibaca untuk tahu perlu MySQL atau tidak).
  Token ngrok tidak pernah ditulis di repo: simpan sekali dengan `ngrok config add-authtoken <TOKEN>`.

  Syarat sekali saja (lihat docs/DEPLOY_GRATIS.md bagian "Cadangan ngrok"):
    - ngrok terpasang:  winget install --id ngrok.ngrok   lalu  ngrok config add-authtoken <TOKEN dari dashboard.ngrok.com>
    - domain gratis tetap dari dashboard.ngrok.com -> Domains (mis. nama-anda.ngrok-free.dev), disimpan di variabel
      lingkungan NGROK_DOMAIN (bukan di kode):  setx NGROK_DOMAIN nama-anda.ngrok-free.dev  lalu buka PowerShell baru
    - ai-service\.venv + ai-service\.env, backend\node_modules + backend\.env (README "Menjalankan di laptop")
    - Mode production (bawaan) butuh kunci lengkap di kedua .env; ALLOWED_ORIGINS berisi ID extension.

.PARAMETER Domain
  Domain ngrok tetap Anda. Kosong = variabel lingkungan NGROK_DOMAIN (nama lama NARAVISI_NGROK_DOMAIN tetap diterima).
  Akhiran yang diterima = $DomainNgrok di bawah (SAMA dengan DOMAIN_NGROK di extension/shared/config.js; dicek tes unit).

.PARAMETER Cek
  Hanya memeriksa domain & menampilkan rencana (PUBLIC_URL, TRUST_PROXY), tanpa menyalakan apa pun.

.PARAMETER Mode
  production (bawaan, untuk orang lain) atau development (hanya untuk mencoba; JANGAN dibagikan).

.PARAMETER MysqldPath
  Lokasi mysqld.exe bila tidak terdeteksi otomatis (service Windows, Laragon, XAMPP).

.PARAMETER TimeoutDetik
  Batas tunggu tiap layanan siap (bawaan 180 detik).

.EXAMPLE
  setx NGROK_DOMAIN nama-anda.ngrok-free.dev     (sekali; buka PowerShell baru)
  powershell -ExecutionPolicy Bypass -File scripts\start-online-ngrok.ps1
  powershell -ExecutionPolicy Bypass -File scripts\start-online-ngrok.ps1 -Cek
#>
param(
  [string]$Domain = $(if ($env:NGROK_DOMAIN) { $env:NGROK_DOMAIN } else { $env:NARAVISI_NGROK_DOMAIN }),
  [ValidateSet('production', 'development')]
  [string]$Mode = 'production',
  [string]$MysqldPath = '',
  [int]$TimeoutDetik = 180,
  [switch]$Cek
)

# Akhiran domain ngrok - SAMA dengan DOMAIN_NGROK di extension/shared/config.js (e2e/unit/api-config.test.mjs memeriksa).
$DomainNgrok = @('ngrok-free.app', 'ngrok-free.dev', 'ngrok.app', 'ngrok.dev', 'ngrok.io')

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$ai = Join-Path $root 'ai-service'
$backend = Join-Path $root 'backend'
$py = Join-Path $ai '.venv\Scripts\python.exe'
$stateDir = Join-Path $env:TEMP 'naravisi-ngrok'
$stateFile = Join-Path $stateDir 'proses.json'

function Gagal([string]$pesan) { Write-Host "GAGAL: $pesan" -ForegroundColor Red; exit 1 }
function Periksa([bool]$syarat, [string]$pesan) { if (-not $syarat) { Gagal $pesan } }
function Port-Terpakai([int]$port) {
  return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}
function Tunggu-Sehat([string]$nama, [string]$url, [hashtable]$headers = @{}) {
  $batas = (Get-Date).AddSeconds($TimeoutDetik)
  Write-Host "Menunggu $nama ($url) ..." -NoNewline
  while ((Get-Date) -lt $batas) {
    try {
      $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5 -Headers $headers
      if ($r.StatusCode -eq 200 -and $r.Content -match '"status"\s*:\s*"ok"') { Write-Host ' siap.' -ForegroundColor Green; return $true }
    } catch { }
    Write-Host '.' -NoNewline
    Start-Sleep -Seconds 2
  }
  Write-Host " belum siap setelah $TimeoutDetik detik. Lihat log di jendelanya." -ForegroundColor Yellow
  return $false
}
$proses = [ordered]@{ dibuat = (Get-Date).ToString('s'); mysql = $null; ai = $null; backend = $null; ngrok = $null }
function Simpan-Proses { New-Item -ItemType Directory -Force $stateDir | Out-Null; $proses | ConvertTo-Json | Set-Content -Path $stateFile -Encoding utf8 }

# --- 0. Syarat ---------------------------------------------------------------
$Domain = ("$Domain").Trim().ToLower() -replace '^https?://', '' -replace '/.*$', ''
Periksa ([bool]$Domain) 'Domain ngrok belum diisi. Isi variabel NGROK_DOMAIN (setx NGROK_DOMAIN nama-anda.ngrok-free.dev, lalu buka PowerShell baru) atau jalankan dengan -Domain.'
$akhiranCocok = $DomainNgrok | Where-Object { $Domain.EndsWith(".$_") }
Periksa (($Domain -match '^[a-z0-9-]+(\.[a-z0-9-]+)+$') -and [bool]$akhiranCocok) "Domain '$Domain' bukan domain ngrok (akhiran yang diterima: $($DomainNgrok -join ', '))."
$url = "https://$Domain"
if ($Cek) {
  Write-Host "Domain ngrok  : $Domain (akhiran $($akhiranCocok | Select-Object -First 1))" -ForegroundColor Green
  Write-Host "PUBLIC_URL    : $url"
  Write-Host 'TRUST_PROXY   : 1 (ngrok = satu reverse proxy di depan backend)'
  Write-Host "APP_ENV       : $Mode"
  Write-Host "Alamat API    : $url/api/v1"
  exit 0
}

Periksa (Test-Path $py) 'ai-service\.venv belum ada. Lihat README: python -m venv .venv lalu pip install -r requirements.txt'
Periksa (Test-Path (Join-Path $ai '.env')) 'ai-service\.env belum ada. Salin dari .env.example lalu isi.'
Periksa (Test-Path (Join-Path $backend 'node_modules')) 'backend\node_modules belum ada. Jalankan: cd backend; npm install'
Periksa (Test-Path (Join-Path $backend '.env')) 'backend\.env belum ada. Salin dari .env.example lalu isi.'
$ngrok = (Get-Command ngrok -ErrorAction SilentlyContinue).Source
Periksa ([bool]$ngrok) 'ngrok belum terpasang. Jalankan: winget install --id ngrok.ngrok  lalu buka PowerShell baru dan: ngrok config add-authtoken <TOKEN>'
foreach ($p in 3000, 8000) {
  Periksa (-not (Port-Terpakai $p)) "Port $p sudah dipakai (NaraVisi lama masih jalan?). Jalankan scripts\stop-online-ngrok.ps1 dulu."
}
if ($Mode -eq 'development') {
  Write-Host 'PERINGATAN: mode development lewat internet hanya untuk mencoba. Jangan bagikan alamatnya.' -ForegroundColor Yellow
}

# --- 1. MySQL lokal ----------------------------------------------------------
$dbLine = Select-String -Path (Join-Path $backend '.env') -Pattern '^\s*DB_DRIVER\s*=' | Select-Object -First 1
$driver = if ($dbLine) { ($dbLine.Line -split '=', 2)[1].Trim().Trim('"').ToLower() } else { 'mysql' }
if ($driver -ne 'mysql') {
  Write-Host "Basis data: $driver (MySQL tidak diperlukan)."
} elseif (Port-Terpakai 3306) {
  Write-Host 'MySQL sudah berjalan (port 3306).' -ForegroundColor Green
} else {
  $svc = Get-Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'mysql|maria' } | Select-Object -First 1
  if (-not $MysqldPath -and $svc) {
    Write-Host "Menyalakan service $($svc.Name) ..."
    try { Start-Service $svc.Name } catch { Gagal "service $($svc.Name) tidak bisa dinyalakan (butuh PowerShell Administrator?)." }
  } else {
    if (-not $MysqldPath) {
      $ver = $null
      $ini = 'C:\laragon\usr\laragon.ini'
      if (Test-Path $ini) {
        $v = Select-String -Path $ini -Pattern '^Version=(mysql-.+)$' | Select-Object -First 1
        if ($v) { $ver = $v.Matches[0].Groups[1].Value.Trim() }
      }
      $calon = @()
      if ($ver) { $calon += "C:\laragon\bin\mysql\$ver\bin\mysqld.exe" }
      $calon += @(Get-ChildItem 'C:\laragon\bin\mysql\*\bin\mysqld.exe' -ErrorAction SilentlyContinue | ForEach-Object FullName)
      $calon += 'C:\xampp\mysql\bin\mysqld.exe'
      $MysqldPath = $calon | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
    }
    Periksa ([bool]$MysqldPath) 'MySQL tidak ditemukan. Nyalakan MySQL sendiri (mis. Laragon: Start All) atau isi -MysqldPath.'
    $myIni = Join-Path (Split-Path -Parent (Split-Path -Parent $MysqldPath)) 'my.ini'
    Write-Host "Menyalakan MySQL: $MysqldPath"
    if (Test-Path $myIni) {
      $p = Start-Process -FilePath $MysqldPath -ArgumentList "--defaults-file=`"$myIni`"" -WindowStyle Minimized -PassThru
    } else {
      $p = Start-Process -FilePath $MysqldPath -WindowStyle Minimized -PassThru
    }
    $proses.mysql = $p.Id
  }
  $batas = (Get-Date).AddSeconds(60)
  while (-not (Port-Terpakai 3306) -and (Get-Date) -lt $batas) { Start-Sleep -Seconds 1 }
  Periksa (Port-Terpakai 3306) 'MySQL tidak menyala dalam 60 detik.'
  Write-Host 'MySQL siap (port 3306).' -ForegroundColor Green
}
Simpan-Proses

# --- 2. Layanan AI (hanya 127.0.0.1) -----------------------------------------
Write-Host 'Menjalankan layanan AI (127.0.0.1:8000) ...'
$p = Start-Process powershell -WorkingDirectory $ai -PassThru -ArgumentList @(
  '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='NaraVisi AI'; `$env:APP_ENV='$Mode'; & '$py' -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --env-file .env"
)
$proses.ai = $p.Id; Simpan-Proses
if (-not (Tunggu-Sehat 'layanan AI' 'http://127.0.0.1:8000/health')) { Gagal 'layanan AI tidak siap. Baca pesan di jendela "NaraVisi AI".' }

# --- 3. Backend: PUBLIC_URL = domain ngrok, di belakang 1 proxy (ngrok) ------
Write-Host "Menjalankan backend (port 3000, APP_ENV=$Mode, PUBLIC_URL=$url, TRUST_PROXY=1) ..."
# Variabel proses menang atas backend\.env (node --env-file tidak menimpa variabel yang sudah ada).
$p = Start-Process powershell -WorkingDirectory $backend -PassThru -ArgumentList @(
  '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='NaraVisi backend'; `$env:APP_ENV='$Mode'; `$env:PUBLIC_URL='$url'; `$env:TRUST_PROXY='1'; npm start"
)
$proses.backend = $p.Id; Simpan-Proses
if (-not (Tunggu-Sehat 'backend' 'http://localhost:3000/api/v1/health')) {
  Gagal 'backend tidak siap. Di mode production, baca daftar yang belum lengkap di jendela "NaraVisi backend".'
}

# --- 4. ngrok dengan domain tetap ---------------------------------------------
Write-Host "Membuka ngrok: $url -> http://localhost:3000 ..."
# ngrok agent v3 terbaru memakai --url; versi lama memakai --domain (lihat docs/DEPLOY_GRATIS.md bila galat).
$p = Start-Process powershell -PassThru -ArgumentList @(
  '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='NaraVisi ngrok'; & '$ngrok' http --url=$url 3000"
)
$proses.ngrok = $p.Id; Simpan-Proses
# Header ini melewati halaman peringatan ngrok gratis (extension juga mengirimnya otomatis untuk domain ngrok).
$publikOk = Tunggu-Sehat 'alamat publik ngrok' "$url/api/v1/health" @{ 'ngrok-skip-browser-warning' = '1' }

try { Set-Clipboard -Value "$url/api/v1" } catch { }
Write-Host ''
Write-Host '================================================================' -ForegroundColor Cyan
Write-Host " NaraVisi (server ngrok) online: $url" -ForegroundColor Cyan
Write-Host '================================================================' -ForegroundColor Cyan
Write-Host "  Alamat API untuk extension : $url/api/v1   (sudah disalin ke clipboard)"
Write-Host "  Dashboard Admin            : $url/admin/"
Write-Host "  Webhook Midtrans Sandbox   : $url/api/v1/payments/notification"
Write-Host ''
Write-Host 'Langkah berikutnya:'
Write-Host '  1. Extension rilis ngrok (npm run build:extension -- --api' $url ') ATAU Pengaturan > Koneksi server > tempel alamat API.'
Write-Host '  2. Laptop harus tetap menyala & terhubung internet selama jadwal uji.'
Write-Host "  3. Bukti: node scripts/uji-asap-server.mjs --url $url --tanpa-deskripsi --out docs/testing/LAMPIRAN/uji-online/uji-asap-ngrok-<tanggal>.txt"
Write-Host '  Berhenti: powershell -ExecutionPolicy Bypass -File scripts\stop-online-ngrok.ps1'
if (-not $publikOk) { exit 1 }
