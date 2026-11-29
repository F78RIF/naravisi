#!/usr/bin/env bash
# NaraVisi · deploy/scripts/update.sh
# Fungsi   : Memperbarui server ke versi terbaru dari GitHub: cadangan DB → git pull (fast-forward saja) → build →
#            up -d → cek https://<DOMAIN>/api/v1/health. Migrasi skema DB berjalan otomatis saat backend start.
# Terkait  : backup-mysql.sh, lib.sh, deploy/README.md langkah 12
# Pemakaian (di VM): bash deploy/scripts/update.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
cd "$NV_ROOT"

DOMAIN="$(nv_env DOMAIN)"

echo "1/5 Cadangan basis data dulu ..."
bash deploy/scripts/backup-mysql.sh

echo "2/5 Mengambil kode terbaru (git pull --ff-only) ..."
SEBELUM="$(git rev-parse --short HEAD)"
git pull --ff-only
SESUDAH="$(git rev-parse --short HEAD)"
echo "    $SEBELUM → $SESUDAH"

echo "3/5 Membangun image ..."
nv_compose build

echo "4/5 Menjalankan versi baru ..."
nv_compose up -d --remove-orphans

echo "5/5 Memeriksa https://${DOMAIN}/api/v1/health ..."
for _ in $(seq 1 36); do
  if JAWAB="$(curl -fsS --max-time 10 "https://${DOMAIN}/api/v1/health" 2>/dev/null)"; then
    echo "    Sehat: $JAWAB"
    nv_compose ps
    docker image prune -f >/dev/null   # buang image lama agar disk tidak penuh
    exit 0
  fi
  sleep 5
done
echo "Belum sehat setelah 3 menit. Lihat: bash deploy/scripts/compose.sh ps && bash deploy/scripts/compose.sh logs --tail 100 backend ai-service" >&2
echo "Kembali ke versi sebelumnya: git checkout $SEBELUM && bash deploy/scripts/compose.sh up -d --build" >&2
exit 1
