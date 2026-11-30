<#
.SYNOPSIS
  Menghentikan cadangan demo ngrok yang dijalankan scripts\start-online-ngrok.ps1 (ngrok, backend, layanan AI).

.DESCRIPTION
  Membaca nomor proses dari %TEMP%\naravisi-ngrok\proses.json lalu menghentikan setiap jendela beserta proses anaknya
  (taskkill /T). MySQL hanya dihentikan bila dinyalakan oleh skrip start DAN -DenganMySQL diberikan; service Windows
  / Laragon yang sudah menyala sebelumnya tidak disentuh.

.PARAMETER DenganMySQL
  Ikut menghentikan mysqld yang dinyalakan skrip start.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\stop-online-ngrok.ps1
#>
param([switch]$DenganMySQL)

$stateFile = Join-Path (Join-Path $env:TEMP 'naravisi-ngrok') 'proses.json'
if (-not (Test-Path $stateFile)) {
  Write-Host 'Tidak ada catatan proses (start-online-ngrok.ps1 belum dijalankan, atau sudah dihentikan).' -ForegroundColor Yellow
  exit 0
}
$proses = Get-Content $stateFile -Raw | ConvertFrom-Json

function Hentikan([string]$nama, $id) {
  if (-not $id) { return }
  if (Get-Process -Id $id -ErrorAction SilentlyContinue) {
    & taskkill.exe /PID $id /T /F | Out-Null
    Write-Host "Dihentikan: $nama (pid $id)" -ForegroundColor Green
  } else {
    Write-Host "Sudah berhenti: $nama (pid $id)"
  }
}

Hentikan 'ngrok' $proses.ngrok
Hentikan 'backend' $proses.backend
Hentikan 'layanan AI' $proses.ai
if ($DenganMySQL) { Hentikan 'MySQL' $proses.mysql }
elseif ($proses.mysql) { Write-Host 'MySQL dibiarkan menyala (tambahkan -DenganMySQL untuk ikut menghentikannya).' }

Remove-Item $stateFile -Force
Write-Host 'Selesai.'
