#!/bin/sh
# Bring the voice server back if it has stopped. Runs every five minutes on an
# NVIDIA Brev machine, as root (it may reload the NVIDIA driver):
#
#   sudo tee /etc/systemd/system/greenpack-voice-watchdog.service >/dev/null <<EOF
#   [Unit]
#   Description=Bring the GreenPack voice server back if it has stopped
#   After=docker.service greenpack-voice.service
#   [Service]
#   Type=oneshot
#   ExecStart=$PWD/brev-watchdog.sh
#   TimeoutStartSec=600
#   EOF
#   sudo tee /etc/systemd/system/greenpack-voice-watchdog.timer >/dev/null <<EOF
#   [Unit]
#   Description=Check the GreenPack voice server every five minutes
#   [Timer]
#   OnBootSec=10min
#   OnUnitActiveSec=5min
#   [Install]
#   WantedBy=timers.target
#   EOF
#   sudo systemctl daemon-reload && sudo systemctl enable --now greenpack-voice-watchdog.timer
#
# Why: on 2026-12-17 a package update replaced the NVIDIA driver on the running
# machine. The loaded driver no longer matched its files ("Driver/library
# version mismatch"), Docker's list of GPU files (/var/run/cdi/nvidia.yaml)
# still named the old ones, and the container could not start again. The fix
# was to reload the driver, regenerate that list and recreate the container,
# which is what this does. Holding the driver packages (apt-mark hold, see the
# README) stops it happening in the first place.
set -u
cd "$(dirname "$0")"
say() { echo "voice watchdog: $*"; }

# "running healthy", or "running starting" while the models load (the image's
# health check allows 20 minutes for that), is fine.
state=$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' \
  greenpack-voice-voice-1 2>/dev/null || echo "missing")
case "$state" in
  "running healthy" | "running starting") exit 0 ;;
esac
say "the server is $state; bringing it back"

if ! nvidia-smi >/dev/null 2>&1; then
  if nvidia-smi 2>&1 | grep -qi "mismatch"; then
    say "the NVIDIA driver was updated underneath the machine; reloading it"
    docker compose stop voice
    systemctl stop nvidia-persistenced 2>/dev/null
    rmmod nvidia_uvm nvidia_drm nvidia_modeset nvidia &&
      modprobe nvidia && modprobe nvidia_uvm && modprobe nvidia_modeset && modprobe nvidia_drm ||
      say "couldn't reload the driver; the machine needs a reboot"
    systemctl start nvidia-persistenced 2>/dev/null
  else
    say "the GPU doesn't answer: $(nvidia-smi 2>&1 | head -1)"
  fi
fi

# Docker finds the driver's files through this list; refresh it in case the
# driver changed.
nvidia-ctk cdi generate --output=/var/run/cdi/nvidia.yaml >/dev/null 2>&1 ||
  say "couldn't regenerate the CDI list"
docker compose up -d --force-recreate voice
