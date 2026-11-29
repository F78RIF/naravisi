#!/usr/bin/env bash
# NaraVisi · deploy/scripts/certbot-init.sh
# Fungsi   : Membuat sertifikat HTTPS Let's Encrypt PERTAMA KALI untuk DOMAIN (webroot), lalu memuat ulang nginx agar
#            beralih ke HTTPS. Perpanjangan selanjutnya otomatis oleh layanan "certbot" di docker-compose.prod.yml
#            (dicek tiap 12 jam; nginx memuat ulang sertifikat tiap 12 jam).
# Terkait  : deploy/nginx/start-nginx.sh, deploy/nginx/http-only.conf.template, deploy/README.md langkah 7
# Pemakaian (di VM, setelah "compose.sh up -d" dan DuckDNS sudah menunjuk ke VM):
#   bash deploy/scripts/certbot-init.sh             # sertifikat asli
#   bash deploy/scripts/certbot-init.sh --staging   # uji dulu (tidak terkena batas Let's Encrypt; sertifikat tidak dipercaya browser)
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

DOMAIN="$(nv_env DOMAIN)"
EMAIL="$(nv_env LETSENCRYPT_EMAIL)"
[ -n "$DOMAIN" ] || { echo "DOMAIN kosong di .env.production." >&2; exit 1; }
[ -n "$EMAIL" ] || { echo "LETSENCRYPT_EMAIL kosong di .env.production." >&2; exit 1; }

EXTRA=()
if [ "${1:-}" = "--staging" ]; then
  EXTRA+=(--staging)
  echo "Mode UJI (staging): sertifikat tidak dipercaya browser. Jalankan ulang tanpa --staging untuk sertifikat asli."
fi

echo "1) Memeriksa DuckDNS: ${DOMAIN} harus menunjuk ke IP publik VM ini ..."
IP_DNS="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1 {print $1}')" || true
IP_VM="$(curl -fsS --max-time 10 https://api.ipify.org || true)"
echo "   DNS: ${IP_DNS:-tidak ditemukan} · IP VM: ${IP_VM:-tidak diketahui}"
if [ -n "$IP_DNS" ] && [ -n "$IP_VM" ] && [ "$IP_DNS" != "$IP_VM" ]; then
  echo "   PERINGATAN: belum sama. Jalankan: bash deploy/scripts/duckdns-update.sh, tunggu 1–2 menit, lalu ulangi." >&2
  exit 1
fi

echo "2) Memeriksa nginx menjawab di port 80 (http://${DOMAIN}/healthz) ..."
curl -fsS --max-time 10 "http://${DOMAIN}/healthz" >/dev/null || {
  echo "   Tidak bisa dijangkau. Periksa: compose.sh ps (nginx Up?), Security List Oracle port 80, firewall VM." >&2
  exit 1
}

echo "3) Meminta sertifikat ke Let's Encrypt ..."
nv_compose run --rm --entrypoint certbot certbot certonly \
  --webroot -w /var/www/certbot -d "$DOMAIN" \
  --email "$EMAIL" --agree-tos --no-eff-email --non-interactive --keep-until-expiring "${EXTRA[@]}"

echo "4) Memuat ulang nginx agar memakai HTTPS ..."
nv_compose restart nginx
sleep 5
if curl -fsS --max-time 15 "https://${DOMAIN}/api/v1/health" >/dev/null 2>&1; then
  echo "Selesai: https://${DOMAIN}/api/v1/health menjawab."
else
  echo "Sertifikat dibuat, tetapi https://${DOMAIN}/api/v1/health belum menjawab. Lihat: bash deploy/scripts/compose.sh logs nginx backend" >&2
fi
