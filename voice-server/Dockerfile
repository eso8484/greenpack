# The voice server: Omnilingual ASR + MADLAD-400 + YarnGPT2 on one NVIDIA GPU.
# Model weights are not in the image: they live in ./models (setup.sh fetches them).

# Python 3.11, not 3.12: omnilingual-asr 0.2.0 declares Requires-Python "<=3.12",
# which pip reads as excluding every 3.12.x patch release (3.12.1 > 3.12).
FROM python:3.11-slim-bookworm AS build
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
# A compiler for kenlm (an Omnilingual dependency that ships as source only).
RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential libsndfile1 zlib1g-dev libbz2-dev liblzma-dev \
 && rm -rf /var/lib/apt/lists/*
RUN python -m venv /opt/venv
ENV PATH=/opt/venv/bin:$PATH
COPY requirements.txt /tmp/requirements.txt
RUN pip install --index-url https://download.pytorch.org/whl/cu126 torch==2.8.0 torchaudio==2.8.0 \
 && pip install --extra-index-url https://fair.pkg.atmeta.com/fairseq2/whl/pt2.8.0/cu126 -r /tmp/requirements.txt \
 && pip check \
 && pip install --no-deps outetts==0.2.3 \
 && pip freeze > /opt/venv/requirements.freeze.txt \
 && cat /opt/venv/requirements.freeze.txt

FROM python:3.11-slim-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends libsndfile1 ffmpeg \
 && rm -rf /var/lib/apt/lists/*
COPY --from=build /opt/venv /opt/venv
ENV PATH=/opt/venv/bin:$PATH \
    PYTHONPATH=/app \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOME=/tmp \
    MODELS_DIR=/models \
    HF_HOME=/models/hf-cache \
    HF_HUB_OFFLINE=1 \
    HF_HUB_DISABLE_TELEMETRY=1 \
    FAIRSEQ2_CACHE_DIR=/models/fairseq2 \
    XDG_CACHE_HOME=/models/cache \
    NUMBA_CACHE_DIR=/models/cache/numba \
    TRANSFORMERS_NO_ADVISORY_WARNINGS=1
WORKDIR /app
COPY voicebox /app/voicebox
COPY eval /app/eval
# docker-compose.yml runs it as the owner of ./models; this is the fallback.
USER 65534:65534
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20m --retries=3 \
  CMD ["python", "-c", "import sys, urllib.request; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4).status == 200 else 1)"]
CMD ["python", "-m", "voicebox"]
