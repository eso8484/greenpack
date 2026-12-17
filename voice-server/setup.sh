#!/usr/bin/env bash
# One-time setup on the GPU box: an Ubuntu machine with an NVIDIA GPU (24 GB,
# e.g. an L4), its driver, Docker and the NVIDIA Container Toolkit. Brev's GPU
# instances come with all of these.
#
#   ./setup.sh                              build, fetch the models, start on 127.0.0.1:8000
#   ./setup.sh --domain 203-0-113-7.sslip.io  ...and serve HTTPS on that name (Caddy, ports 80/443)
#   ./setup.sh --tunnel                     ...or through a temporary Cloudflare quick tunnel
#   ./setup.sh --all-models                 also fetch NaijaVox, to compare listeners in the evaluation
#
# Re-running it is safe: the key in .env is kept, and models already fetched are skipped.
set -euo pipefail
cd "$(dirname "$0")"

DOMAIN=""
TUNNEL=0
FETCH_ARGS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN="${2:?--domain needs a host name}"; shift 2 ;;
    --tunnel) TUNNEL=1; shift ;;
    --all-models) FETCH_ARGS+=(--all); shift ;;
    -h|--help) sed -n '2,13p' "$0"; exit 0 ;;
    *) echo "setup: unknown option $1 (see --help)" >&2; exit 2 ;;
  esac
done

say() { printf '\nsetup: %s\n' "$*"; }
need() { command -v "$1" >/dev/null 2>&1 || { echo "setup: $1 is not installed" >&2; exit 1; }; }
need docker
need openssl
need curl
need python3
docker compose version >/dev/null 2>&1 || { echo "setup: Docker Compose v2 is missing" >&2; exit 1; }

if command -v nvidia-smi >/dev/null 2>&1; then
  nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader
else
  echo "setup: warning: nvidia-smi not found. Is this a GPU machine?" >&2
fi
if ! docker info --format '{{json .Runtimes}}' 2>/dev/null | grep -q nvidia; then
  echo "setup: warning: Docker has no 'nvidia' runtime, so the container won't see the GPU." >&2
  echo "       Install the NVIDIA Container Toolkit, then run this again:" >&2
  echo "       https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html" >&2
fi

# --- .env: the key and the settings (only this user can read it) -------------
if [ ! -f .env ]; then
  (umask 077 && cp .env.example .env)
  key="$(openssl rand -hex 32)"
  sed -i "s/^VOICE_API_KEY=.*/VOICE_API_KEY=${key}/" .env
  unset key
  say "made a new key in .env. Keep it secret: the store needs it as SPITCH_API_KEY."
fi
chmod 600 .env
set_env() {
  if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else printf '%s=%s\n' "$1" "$2" >> .env; fi
}
set_env VOICE_UID "$(id -u)"
set_env VOICE_GID "$(id -g)"
if [ -n "$DOMAIN" ]; then set_env VOICE_DOMAIN "$DOMAIN"; fi
mkdir -p models

# --- build, fetch, start -------------------------------------------------------
say "building the image (the first build downloads PyTorch and CUDA libraries, several GB)"
docker compose build

say "fetching the models into ./models (about 25 GB the first time; this takes a while)"
docker compose run --rm -e HF_HUB_OFFLINE=0 voice python -m voicebox.fetch_models "${FETCH_ARGS[@]}"

PROFILES=()
if [ -n "$DOMAIN" ]; then PROFILES+=(--profile caddy); fi
if [ "$TUNNEL" = 1 ]; then PROFILES+=(--profile tunnel); fi
docker compose "${PROFILES[@]}" up -d

say "waiting for the models to load into the GPU (a few minutes)"
for _ in $(seq 1 240); do
  if curl -fsS --max-time 3 http://127.0.0.1:8000/health >/dev/null 2>&1; then break; fi
  sleep 5
done
if ! curl -fsS --max-time 3 http://127.0.0.1:8000/health; then
  echo
  echo "setup: the server did not come up. Look at: docker compose logs voice" >&2
  exit 1
fi
echo

say "self-test: translating, speaking and listening in all four languages"
python3 -m voicebox.selftest --url http://127.0.0.1:8000 --out selftest-out || true

echo
if [ -n "$DOMAIN" ]; then
  say "public address: https://$DOMAIN (the certificate can take a minute the first time)"
  echo "  check it:   python3 -m voicebox.selftest --url https://$DOMAIN"
  echo "  then, in Vercel: SPITCH_BASE_URL=https://$DOMAIN and SPITCH_API_KEY=<VOICE_API_KEY in .env>, and redeploy."
elif [ "$TUNNEL" = 1 ]; then
  sleep 8
  url="$(docker compose logs tunnel 2>&1 | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true)"
  say "tunnel address: ${url:-not ready yet; run: docker compose logs tunnel | grep trycloudflare}"
  echo "  It changes every time the tunnel restarts: fine for trying, not for shoppers."
else
  say "the server answers on 127.0.0.1:8000 only. Re-run with --domain or --tunnel, or on Brev see \"On NVIDIA Brev\" in README.md, to reach it from the store."
fi
