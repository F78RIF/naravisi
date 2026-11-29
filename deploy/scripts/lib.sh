#!/usr/bin/env bash
# NaraVisi · deploy/scripts/lib.sh
# Fungsi   : Fungsi bersama skrip server: lokasi repo, membaca SATU variabel dari .env.production tanpa menjalankan
#            berkas itu (aman dari isi yang aneh) dan tanpa mencetak nilainya.
# Terkait  : duckdns-update.sh, certbot-init.sh, backup-mysql.sh, restore-mysql.sh, update.sh
# Pemakaian: source "$(dirname "$0")/lib.sh"
set -euo pipefail

NV_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NV_ENV="${NARAVISI_ENV_FILE:-$NV_ROOT/.env.production}"
NV_BACKUP_DIR="${NARAVISI_BACKUP_DIR:-/srv/naravisi-backups}"

nv_env() {
  # nv_env NAMA → nilai NAMA dari .env.production (baris terakhir menang; tanda kutip pembungkus dibuang).
  local nama="$1" nilai
  [ -f "$NV_ENV" ] || { echo "Berkas $NV_ENV belum ada (lihat deploy/README.md langkah 5)." >&2; return 1; }
  nilai="$(grep -E "^${nama}=" "$NV_ENV" | tail -n 1 | cut -d= -f2- | tr -d '\r')" || true
  nilai="${nilai%\"}"; nilai="${nilai#\"}"; nilai="${nilai%\'}"; nilai="${nilai#\'}"
  printf '%s' "$nilai"
}

nv_compose() {
  docker compose --env-file "$NV_ENV" -f "$NV_ROOT/deploy/docker-compose.prod.yml" "$@"
}

nv_waktu() { date '+%Y-%m-%d %H:%M:%S'; }
