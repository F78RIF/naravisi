#!/usr/bin/env bash
# NaraVisi · deploy/scripts/restore-mysql.sh
# Fungsi   : Memulihkan basis data dari berkas cadangan backup-mysql.sh. MENIMPA data saat ini, jadi wajib konfirmasi
#            dengan mengetik PULIHKAN. Backend dihentikan selama pemulihan lalu dinyalakan lagi.
# Terkait  : backup-mysql.sh, lib.sh, deploy/README.md bagian "Backup & update"
# Pemakaian: bash deploy/scripts/restore-mysql.sh /srv/naravisi-backups/naravisi-20261201-023000.sql.gz
#            bash deploy/scripts/restore-mysql.sh            # tanpa argumen: daftar cadangan yang ada
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

BERKAS="${1:-}"
if [ -z "$BERKAS" ]; then
  echo "Cadangan yang tersedia (terbaru di bawah):"
  ls -1tr "$NV_BACKUP_DIR"/naravisi-*.sql.gz 2>/dev/null || echo "  (belum ada)"
  echo "Pemakaian: bash $0 <berkas.sql.gz>"
  exit 1
fi
[ -f "$BERKAS" ] || { echo "Berkas tidak ditemukan: $BERKAS" >&2; exit 1; }
gzip -t "$BERKAS" || { echo "Berkas rusak (gzip -t gagal): $BERKAS" >&2; exit 1; }

echo "PERINGATAN: data NaraVisi saat ini akan DIGANTI dengan isi $BERKAS."
echo "Sebelumnya dibuat cadangan pengaman dari data sekarang."
read -r -p "Ketik PULIHKAN untuk melanjutkan: " JAWAB
[ "$JAWAB" = "PULIHKAN" ] || { echo "Dibatalkan."; exit 1; }

bash "$(dirname "${BASH_SOURCE[0]}")/backup-mysql.sh" || echo "Cadangan pengaman gagal dibuat; lanjut karena Anda sudah mengonfirmasi." >&2

echo "Menghentikan backend ..."
nv_compose stop backend

echo "Memulihkan ..."
# shellcheck disable=SC2016  # kata sandi diuraikan di DALAM container
gunzip -c "$BERKAS" | nv_compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot'

echo "Menyalakan backend (migrasi skema berjalan otomatis) ..."
nv_compose start backend
for _ in $(seq 1 30); do
  if nv_compose exec -T backend node -e "fetch('http://127.0.0.1:3000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    echo "Selesai: backend sehat."
    exit 0
  fi
  sleep 5
done
echo "Backend belum sehat setelah 150 detik. Lihat: bash deploy/scripts/compose.sh logs backend" >&2
exit 1
