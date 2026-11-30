#!/usr/bin/env bash
# NaraVisi · deploy/huggingface/start.sh
# Fungsi   : Pengawas proses sederhana di kontainer (Render / Space): menjalankan ai-service (127.0.0.1:8000) dan backend (0.0.0.0:$PORT),
#            lalu mematikan SEMUA bila salah satu berhenti, sehingga Render / Hugging Face menjalankan ulang kontainer
#            (tidak ada keadaan "setengah hidup": backend jalan tetapi AI mati, atau sebaliknya).
# Terkait  : deploy/huggingface/Dockerfile, docs/DEPLOY_GRATIS.md
set -uo pipefail

log() { printf '[start] %s\n' "$*"; }

# PUBLIC_URL kosong → alamat Space dari Hugging Face (SPACE_HOST, mis. nama-naravisi.hf.space).
if [ -z "${PUBLIC_URL:-}" ] && [ -n "${SPACE_HOST:-}" ]; then
  export PUBLIC_URL="https://${SPACE_HOST}"
  log "PUBLIC_URL diambil dari SPACE_HOST: ${PUBLIC_URL}"
fi
# Render (jalur utama, render.yaml): alamat publik dari RENDER_EXTERNAL_URL (https://nama.onrender.com).
if [ -z "${PUBLIC_URL:-}" ] && [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
  export PUBLIC_URL="${RENDER_EXTERNAL_URL}"
  log "PUBLIC_URL diambil dari RENDER_EXTERNAL_URL: ${PUBLIC_URL}"
fi

# Image tanpa BLIP: cadangan lokal tidak ada → FALLBACK_PROVIDER=none (cadangan cloud lewat CAPTION_CHAIN).
if [ "${ENABLE_BLIP_FALLBACK:-false}" != "true" ] && [ -z "${FALLBACK_PROVIDER:-}" ]; then
  export FALLBACK_PROVIDER=none
fi

APP_DIR="${NARAVISI_APP_DIR:-/app}" # uji lokal: folder repo
cd "$APP_DIR/ai-service" || exit 1
# Satu worker (bawaan uvicorn, ditulis eksplisit): setiap worker tambahan = satu salinan Python lagi di RAM 512 MB Render.
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1 --no-access-log &
AI_PID=$!
log "ai-service berjalan (pid ${AI_PID}) di 127.0.0.1:8000"

cd "$APP_DIR/backend" || exit 1
node src/server.js &
BE_PID=$!
log "backend berjalan (pid ${BE_PID}) di port ${PORT:-7860}"

stop_all() {
  kill -TERM "$AI_PID" "$BE_PID" 2>/dev/null || true
}
trap 'log "sinyal berhenti diterima"; stop_all' TERM INT

# Tunggu proses PERTAMA yang berhenti (bash ≥ 4.3), lalu hentikan yang lain.
wait -n "$AI_PID" "$BE_PID"
STATUS=$?
if kill -0 "$AI_PID" 2>/dev/null; then MATI="backend"; else MATI="ai-service"; fi
log "${MATI} berhenti (kode ${STATUS}); menghentikan semua proses"
stop_all
wait
[ "$STATUS" -eq 0 ] && STATUS=1 # berhenti tanpa diminta tetap dianggap gagal agar kontainer dijalankan ulang
exit "$STATUS"
