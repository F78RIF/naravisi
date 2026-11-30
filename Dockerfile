# NaraVisi · deploy/huggingface/Dockerfile  (SALINAN IDENTIK: /Dockerfile di akar repo, untuk Back4app Root = /.
#            Ubah keduanya bersamaan; kesamaannya dicek backend/test/render.test.js.)
# Fungsi   : SATU image untuk Back4app Containers (jalur UTAMA, tanpa kartu), Render (render.yaml; butuh kartu) atau
#            Hugging Face Spaces (Space Docker butuh akun PRO): backend Node.js + ai-service Python dalam satu kontainer.
#            Backend di PORT (Back4app 8080, Render 10000 — diisi platform; bawaan image 7860 = port Space);
#            ai-service hanya di 127.0.0.1:8000.
# Kebutuhan: semua RF lewat backend, PF-04/PF-13 (Gemini + rantai cloud), RNF-07 (HTTPS disediakan Hugging Face)
# Terkait  : render.yaml, deploy/huggingface/start.sh, deploy/huggingface/README.md, deploy/huggingface/siapkan-space.mjs,
#            docs/DEPLOY_GRATIS.md, scripts/ukur-ram-server.mjs
#
# Konteks build = AKAR REPO (atau folder hasil `npm run hf:siapkan` = dist/hf-space/, susunannya sama):
#   backend/{package.json,package-lock.json,src,public,scripts}, ai-service/{requirements.txt,app,eval/data},
#   deploy/huggingface/start.sh
# Back4app (utama): New App → Containers → repo GitHub → Root directory = / (memakai /Dockerfile, salinan file ini),
#   Port = 8080 + variabel PORT=8080 (lihat docs/DEPLOY_GRATIS.md bagian 3).
# Render (butuh kartu): render.yaml → Dockerfile Path = deploy/huggingface/Dockerfile, Docker Build Context = . (akar repo).
# Hugging Face (opsi): Dockerfile disalin ke akar repo Space. Port: Render mengisi PORT sendiri; Hugging Face 7860.
#
# Hemat memori (Back4app Free = 256 MB, Render Free = 512 MB): uvicorn 1 worker (start.sh), NODE_OPTIONS membatasi heap V8
# ±128 MB, MALLOC_ARENA_MAX=2
# membatasi arena malloc glibc (Python & Node), pustaka berat (google-genai, torch) diimpor malas saat pertama dipakai.
# Hasil ukur: docs/testing/LAMPIRAN/pemeriksaan-render/.
#
# Penyimpanan kontainer (Render Free / Space) TIDAK permanen: semua data ada di MySQL online (DB_SSL=true). Disk kontainer hanya untuk cache model.
#
# Build arg ENABLE_BLIP_FALLBACK:
#   false (bawaan) — tanpa torch/transformers: image kecil, Space cepat menyala; cadangan AI lewat CAPTION_CHAIN cloud.
#   true           — + torch CPU & BLIP/MarianMT: image ±2 GB, model ±1,3 GB diunduh ULANG setiap Space menyala (lambat).

# --- Tahap 1: dependensi Node.js (versi persis dari package-lock.json) -------------------------------------------
FROM node:22-bookworm-slim AS node-deps
WORKDIR /build/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# --- Tahap 2: image akhir (Python 3.12 + biner Node.js 22 dari tahap 1, sama-sama Debian bookworm) ----------------
FROM python:3.12-slim-bookworm

ARG ENABLE_BLIP_FALLBACK=false

# tini = PID 1 kecil: meneruskan sinyal berhenti dari Hugging Face ke start.sh & membersihkan proses yatim.
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY --from=node-deps /usr/local/bin/node /usr/local/bin/node

# Hugging Face menjalankan kontainer sebagai uid 1000 → buat pengguna itu dan bekerja di rumahnya.
RUN useradd --create-home --uid 1000 user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/home/user/.cache/huggingface \
    ENABLE_BLIP_FALLBACK=${ENABLE_BLIP_FALLBACK}

WORKDIR /app
COPY ai-service/requirements.txt ai-service/requirements.txt
RUN set -eu; \
    if [ "$ENABLE_BLIP_FALLBACK" = "true" ]; then \
      pip install --index-url https://download.pytorch.org/whl/cpu "torch>=2.6,<3"; \
      pip install -r ai-service/requirements.txt; \
    else \
      grep -vE '^(torch|transformers|sentencepiece|sacremoses)\b' ai-service/requirements.txt > /tmp/req-tanpa-blip.txt; \
      pip install -r /tmp/req-tanpa-blip.txt; \
    fi

COPY --chown=user ai-service/app ai-service/app
COPY --chown=user ai-service/eval/data ai-service/eval/data
COPY --chown=user --from=node-deps /build/backend/node_modules backend/node_modules
COPY --chown=user backend/package.json backend/package-lock.json backend/
COPY --chown=user backend/src backend/src
COPY --chown=user backend/public backend/public
COPY --chown=user backend/scripts backend/scripts
COPY --chown=user deploy/huggingface/start.sh /app/start.sh
RUN sed -i 's/\r$//' /app/start.sh && chmod 0755 /app/start.sh && mkdir -p "$HF_HOME" && chown -R user /home/user

# Bawaan yang aman untuk Space. Rahasia (JWT_SECRET, MYSQL_*, GEMINI_API_KEY, MIDTRANS_SERVER_KEY, ADMIN_*) TIDAK di sini:
# diisi di Settings → Variables and secrets Space dan dibaca sebagai variabel lingkungan.
ENV APP_ENV=production \
    NODE_ENV=production \
    PORT=7860 \
    AI_SERVICE_URL=http://127.0.0.1:8000 \
    TRUST_PROXY=1 \
    DB_DRIVER=mysql \
    DB_SSL=true \
    CAPTION_PROVIDER=gemini \
    MIDTRANS_IS_PRODUCTION=false \
    NODE_OPTIONS="--max-old-space-size=128" \
    MALLOC_ARENA_MAX=2

USER user
EXPOSE 7860 8080

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["/app/start.sh"]
