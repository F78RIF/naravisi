#!/usr/bin/env bash
# NaraVisi · deploy/scripts/backup-mysql.sh
# Fungsi   : Cadangan MySQL (mysqldump terkompresi) ke /srv/naravisi-backups, menyimpan 7 hari terakhir.
#            Dijalankan cron tiap hari 02.30 (setup-server.sh) dan otomatis sebelum update.sh.
#            Kata sandi MySQL TIDAK lewat baris perintah host: dibaca di dalam container dari variabelnya sendiri.
# Terkait  : restore-mysql.sh, lib.sh, docker-compose.prod.yml (layanan mysql)
# Pemakaian: bash deploy/scripts/backup-mysql.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

SIMPAN_HARI="${SIMPAN_HARI:-7}"
mkdir -p "$NV_BACKUP_DIR"
chmod 700 "$NV_BACKUP_DIR"
umask 077

BERKAS="$NV_BACKUP_DIR/naravisi-$(date '+%Y%m%d-%H%M%S').sql.gz"
SEMENTARA="$BERKAS.sedang-dibuat"

if ! nv_compose ps --status running --services 2>/dev/null | grep -qx mysql; then
  echo "$(nv_waktu) Cadangan GAGAL: container mysql tidak berjalan." >&2
  exit 1
fi

# shellcheck disable=SC2016  # $MYSQL_* sengaja diuraikan di DALAM container
if nv_compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --quick --routines --triggers --databases "$MYSQL_DATABASE"' \
  | gzip -9 > "$SEMENTARA" && gzip -t "$SEMENTARA" && [ "$(stat -c %s "$SEMENTARA")" -gt 1024 ]; then
  mv "$SEMENTARA" "$BERKAS"
  echo "$(nv_waktu) Cadangan dibuat: $BERKAS ($(du -h "$BERKAS" | cut -f1))"
else
  rm -f "$SEMENTARA"
  echo "$(nv_waktu) Cadangan GAGAL (mysqldump/gzip). Lihat: bash deploy/scripts/compose.sh logs mysql" >&2
  exit 1
fi

# Simpan SIMPAN_HARI hari terakhir.
find "$NV_BACKUP_DIR" -maxdepth 1 -name 'naravisi-*.sql.gz' -mtime +"$((SIMPAN_HARI - 1))" -print -delete \
  | sed "s/^/$(nv_waktu) Dihapus (lebih dari ${SIMPAN_HARI} hari): /"
