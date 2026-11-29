#!/usr/bin/env bash
# NaraVisi · deploy/scripts/setup-server.sh
# Fungsi   : Menyiapkan VM Ubuntu (Oracle Cloud Always Free, ARM64) SEKALI: pembaruan sistem, Docker + compose plugin,
#            firewall hanya 22/80/443, fail2ban untuk SSH, swap, folder /srv/naravisi, dan cron (DuckDNS tiap 5 menit,
#            cadangan MySQL harian). Aman dijalankan ulang (idempoten).
# Terkait  : deploy/README.md langkah 3, deploy/oracle/firewall.sh, deploy/scripts/duckdns-update.sh, backup-mysql.sh
# Pemakaian (di VM, sebagai pengguna ubuntu):
#   sudo bash setup-server.sh                 # swap 4 GB (bawaan)
#   sudo SWAP_GB=2 bash setup-server.sh       # swap 2 GB
#
# Skrip ini TIDAK berisi token, kata sandi, atau kunci. Token DuckDNS dibaca cron dari /srv/naravisi/.env.production.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Jalankan dengan sudo: sudo bash $0" >&2
  exit 1
fi

APP_DIR=/srv/naravisi
APP_USER="${SUDO_USER:-ubuntu}"
SWAP_GB="${SWAP_GB:-4}"
export DEBIAN_FRONTEND=noninteractive

langkah() { printf '\n==> %s\n' "$*"; }

langkah "1/7 Memperbarui sistem"
apt-get update -y
apt-get -o Dpkg::Options::=--force-confold upgrade -y
apt-get install -y ca-certificates curl gnupg git unattended-upgrades
dpkg-reconfigure -f noninteractive unattended-upgrades   # pembaruan keamanan otomatis

langkah "2/7 Memasang Docker Engine + plugin compose (repositori resmi Docker)"
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
else
  echo "Docker sudah terpasang: $(docker --version)"
fi
systemctl enable --now docker
usermod -aG docker "$APP_USER"
docker compose version

langkah "3/7 Firewall: hanya 22 (SSH), 80 (HTTP), 443 (HTTPS)"
# Image Ubuntu Oracle memakai iptables-persistent dengan aturan bawaan Oracle (termasuk aturan layanan instance
# 169.254.0.0/16 yang tidak boleh dihapus). Di image itu, memasang ufw akan MENGHAPUS iptables-persistent.
# Karena itu: ufw dipakai hanya bila bisa dipasang tanpa menghapus paket lain; selain itu dipakai iptables
# (deploy/oracle/firewall.sh) — hasilnya sama: hanya 22/80/443 yang diterima.
SKRIP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if apt-get -s install ufw 2>/dev/null | grep -q '^Remv'; then
  echo "ufw akan menghapus iptables-persistent (aturan bawaan Oracle) — memakai iptables."
  FIREWALL=iptables
  if [ -f "$SKRIP_DIR/../oracle/firewall.sh" ]; then
    bash "$SKRIP_DIR/../oracle/firewall.sh"
  else
    echo "PERINGATAN: deploy/oracle/firewall.sh tidak ditemukan di sebelah skrip ini. Jalankan setelah git clone:" >&2
    echo "  sudo bash $APP_DIR/deploy/oracle/firewall.sh" >&2
  fi
else
  FIREWALL=ufw
  apt-get install -y ufw
  ufw default deny incoming
  ufw default allow outgoing
  ufw allow 22/tcp comment 'SSH'
  ufw allow 80/tcp comment 'HTTP (Lets Encrypt + alih ke HTTPS)'
  ufw allow 443/tcp comment 'HTTPS NaraVisi'
  ufw --force enable
  ufw status verbose
fi

langkah "4/7 fail2ban untuk SSH (5 gagal dalam 10 menit → diblokir 1 jam)"
apt-get install -y fail2ban python3-systemd
BANACTION=iptables-multiport
[ "$FIREWALL" = ufw ] && BANACTION=ufw
cat > /etc/fail2ban/jail.d/naravisi-sshd.local <<EOF
[sshd]
enabled  = true
backend  = systemd
maxretry = 5
findtime = 10m
bantime  = 1h
banaction = ${BANACTION}
EOF
systemctl enable fail2ban
systemctl restart fail2ban
fail2ban-client status sshd || true

langkah "5/7 Swap ${SWAP_GB} GB (cadangan RAM saat build & saat BLIP dimuat)"
if swapon --show | grep -q '/swapfile'; then
  echo "Swap /swapfile sudah aktif."
else
  fallocate -l "${SWAP_GB}G" /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=$((SWAP_GB * 1024))
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
echo 'vm.swappiness=10' > /etc/sysctl.d/99-naravisi.conf
sysctl --system >/dev/null
free -h

langkah "6/7 Folder ${APP_DIR}"
install -d -m 0750 -o "$APP_USER" -g "$APP_USER" "$APP_DIR"
install -d -m 0700 -o "$APP_USER" -g "$APP_USER" /srv/naravisi-backups /srv/naravisi-logs

langkah "7/7 Cron: DuckDNS tiap 5 menit, cadangan MySQL tiap hari 02.30"
cat > /etc/cron.d/naravisi <<EOF
# NaraVisi — dibuat deploy/scripts/setup-server.sh. Token DuckDNS dibaca dari ${APP_DIR}/.env.production.
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
*/5 * * * * ${APP_USER} [ -f ${APP_DIR}/deploy/scripts/duckdns-update.sh ] && bash ${APP_DIR}/deploy/scripts/duckdns-update.sh >> /srv/naravisi-logs/duckdns.log 2>&1
30 2 * * *  ${APP_USER} [ -f ${APP_DIR}/deploy/scripts/backup-mysql.sh ] && bash ${APP_DIR}/deploy/scripts/backup-mysql.sh >> /srv/naravisi-logs/backup.log 2>&1
EOF
chmod 644 /etc/cron.d/naravisi

cat <<EOF

Selesai. Firewall: ${FIREWALL}. Langkah berikutnya (deploy/README.md):
  1. KELUAR lalu SSH lagi agar grup docker berlaku:   exit
  2. git clone <repo> ${APP_DIR}
  3. cp ${APP_DIR}/.env.production.example ${APP_DIR}/.env.production && nano ${APP_DIR}/.env.production
EOF
