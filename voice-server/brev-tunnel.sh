#!/bin/sh
# Keep a reverse SSH tunnel open from this machine to a small HTTPS proxy (a
# server with Caddy and a real certificate), so the store can reach the voice
# server without a Brev secure link.
#
# Why: Brev's secure links sit behind Cloudflare, which answers requests from
# cloud servers such as Vercel's with a browser check ("Just a moment...", 403).
# From a home connection they pass, so every test looked fine, but the store's
# calls never arrived (2026-12-18).
#
# .env on this machine:
#   VOICE_TUNNEL=<user>@<proxy host>   the proxy's tunnel-only account
#   VOICE_TUNNEL_PORT=18000            port on the proxy's 127.0.0.1 (default 18000)
# The key is ~/.ssh/voice_tunnel. On the proxy, that key's authorized_keys line
# allows nothing but this one listening port:
#   restrict,port-forwarding,permitlisten="127.0.0.1:18000",permitopen="127.0.0.1:9" ssh-ed25519 ...
# and Caddy forwards the public name to it:
#   voice.<proxy name> {
#   	reverse_proxy 127.0.0.1:18000
#   }
#
# Run as a service, after the voice server's:
#
#   sudo tee /etc/systemd/system/greenpack-voice-tunnel.service >/dev/null <<EOF
#   [Unit]
#   Description=GreenPack voice server: tunnel to the HTTPS proxy
#   After=network-online.target greenpack-voice.service
#   Wants=network-online.target
#   [Service]
#   User=$(id -un)
#   ExecStart=$PWD/brev-tunnel.sh
#   Restart=always
#   RestartSec=15
#   [Install]
#   WantedBy=multi-user.target
#   EOF
#   sudo systemctl daemon-reload && sudo systemctl enable --now greenpack-voice-tunnel
set -eu
cd "$(dirname "$0")"
val() { sed -n "s/^$1=//p" .env | tail -n 1; }
dest=$(val VOICE_TUNNEL)
port=$(val VOICE_TUNNEL_PORT)
bind=$(val VOICE_BIND)
[ -n "$dest" ] || { echo "VOICE_TUNNEL is not set in .env" >&2; exit 1; }
exec ssh -N -i "$HOME/.ssh/voice_tunnel" -o IdentitiesOnly=yes -o BatchMode=yes \
  -o StrictHostKeyChecking=yes -o ExitOnForwardFailure=yes \
  -o ServerAliveInterval=20 -o ServerAliveCountMax=3 \
  -R "127.0.0.1:${port:-18000}:${bind:-127.0.0.1}:8000" "$dest"
