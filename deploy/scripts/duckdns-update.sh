#!/usr/bin/env bash
# NaraVisi · deploy/scripts/duckdns-update.sh
# Fungsi   : Menjaga nama DuckDNS menunjuk ke IP publik VM. Dijalankan cron tiap 5 menit (lihat setup-server.sh).
#            Token dibaca dari .env.production (DUCKDNS_SUBDOMAIN, DUCKDNS_TOKEN) dan TIDAK pernah dicetak;
#            token dikirim lewat stdin curl (-K -) agar tidak terlihat di daftar proses.
# Terkait  : deploy/scripts/lib.sh, .env.production.example
# Pemakaian: bash deploy/scripts/duckdns-update.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

SUB="$(nv_env DUCKDNS_SUBDOMAIN)"
TOKEN="$(nv_env DUCKDNS_TOKEN)"
SUB="${SUB%.duckdns.org}"
if [ -z "$SUB" ] || [ -z "$TOKEN" ]; then
  echo "$(nv_waktu) DuckDNS dilewati: DUCKDNS_SUBDOMAIN atau DUCKDNS_TOKEN kosong di .env.production." >&2
  exit 1
fi

HASIL="$(printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip="\n' "$SUB" "$TOKEN" | curl -fsS --max-time 20 -K -)" || HASIL="GAGAL"
if [ "$HASIL" = "OK" ]; then
  echo "$(nv_waktu) DuckDNS OK (${SUB}.duckdns.org)"
else
  echo "$(nv_waktu) DuckDNS GAGAL (jawaban: ${HASIL%%$'\n'*}) — periksa token & nama di .env.production" >&2
  exit 1
fi
