#!/bin/sh
# Start the voice server on an NVIDIA Brev machine once its mesh address (wt0)
# is up. A Brev secure link reaches the machine over that mesh, so the server
# listens there (VOICE_BIND), not on 127.0.0.1. Run at boot as a service:
#
#   sudo tee /etc/systemd/system/greenpack-voice.service >/dev/null <<EOF
#   [Unit]
#   Description=GreenPack voice server (on the Brev mesh address)
#   After=docker.service netbird.service network-online.target
#   Wants=network-online.target netbird.service
#   Requires=docker.service
#   [Service]
#   Type=oneshot
#   RemainAfterExit=yes
#   User=$(id -un)
#   ExecStart=$PWD/brev-start.sh
#   TimeoutStartSec=420
#   [Install]
#   WantedBy=multi-user.target
#   EOF
#   sudo systemctl daemon-reload && sudo systemctl enable --now greenpack-voice
set -eu
cd "$(dirname "$0")"
for i in $(seq 1 60); do
  addr=$(ip -4 -brief addr show wt0 2>/dev/null | awk "{print \$3}" | cut -d/ -f1)
  [ -n "$addr" ] && break
  sleep 5
done
[ -n "$addr" ] || { echo "no wt0 address after 5 minutes" >&2; exit 1; }
if grep -q "^VOICE_BIND=" .env; then sed -i "s/^VOICE_BIND=.*/VOICE_BIND=$addr/" .env; else echo "VOICE_BIND=$addr" >> .env; fi
exec docker compose up -d voice
