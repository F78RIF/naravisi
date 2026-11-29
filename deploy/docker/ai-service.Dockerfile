# NaraVisi · deploy/docker/ai-service.Dockerfile
# Fungsi   : Image layanan AI (Python 3.12, FastAPI) untuk VM ARM64 (juga amd64); konteks build = folder ai-service/.
# Kebutuhan: RF-09, RF-10, PF-04, PF-13 (Gemini utama, rantai cloud, BLIP cadangan di CPU)
# Terkait  : deploy/docker-compose.prod.yml, ai-service.Dockerfile.dockerignore, ai-service/requirements.txt
#
# Build arg ENABLE_BLIP_FALLBACK:
#   true  (bawaan) — pasang torch CPU + transformers untuk cadangan BLIP + MarianMT (image ±1,5 GB, RAM ±3 GB saat jalan)
#   false          — tanpa torch/transformers (image ±250 MB, RAM < 1 GB) untuk VM kecil; cadangan lewat CAPTION_CHAIN cloud
FROM python:3.12-slim-bookworm

ARG ENABLE_BLIP_FALLBACK=true
# Diisi otomatis oleh BuildKit/buildx: arm64 (Oracle Ampere) atau amd64.
ARG TARGETARCH

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/models \
    ENABLE_BLIP_FALLBACK=${ENABLE_BLIP_FALLBACK}

WORKDIR /app
COPY requirements.txt .

# torch CPU: di linux/arm64 roda PyPI sudah versi CPU (tanpa CUDA); di amd64 dipakai indeks CPU PyTorch agar kecil.
RUN set -eu; \
    if [ "$ENABLE_BLIP_FALLBACK" = "true" ]; then \
      if [ "${TARGETARCH:-$(dpkg --print-architecture)}" = "arm64" ]; then \
        pip install "torch>=2.6,<3"; \
      else \
        pip install --index-url https://download.pytorch.org/whl/cpu "torch>=2.6,<3"; \
      fi; \
      pip install -r requirements.txt; \
    else \
      grep -vE '^(torch|transformers|sentencepiece|sacremoses)\b' requirements.txt > requirements-tanpa-blip.txt; \
      pip install -r requirements-tanpa-blip.txt; \
    fi

COPY app ./app

RUN useradd --create-home --uid 10001 naravisi && mkdir -p /models /app/eval/data && chown -R naravisi /models
USER naravisi
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=5 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4).status == 200 else 1)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
