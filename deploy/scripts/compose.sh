#!/usr/bin/env bash
# NaraVisi · deploy/scripts/compose.sh
# Fungsi   : Penyingkat "docker compose" untuk production: selalu memakai .env.production dan docker-compose.prod.yml.
# Terkait  : deploy/docker-compose.prod.yml, .env.production.example, deploy/README.md
# Pemakaian (di VM):  bash deploy/scripts/compose.sh up -d --build
#                     bash deploy/scripts/compose.sh ps
#                     bash deploy/scripts/compose.sh logs -f backend
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${NARAVISI_ENV_FILE:-$ROOT/.env.production}"

if [ ! -f "$ENV_FILE" ]; then
  echo "Berkas $ENV_FILE belum ada. Salin dari .env.production.example lalu isi (lihat deploy/README.md langkah 5)." >&2
  exit 1
fi

exec docker compose --env-file "$ENV_FILE" -f "$ROOT/deploy/docker-compose.prod.yml" "$@"
