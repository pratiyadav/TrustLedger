#!/usr/bin/env bash
# Run only on your own private Linux VM with Docker Compose v2 installed.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
if [[ ! -f .env ]]; then
  printf 'DB_PASS=%s\nFILE_KEY=%s\nWEB_PORT=8042\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" >.env
fi
docker compose config -q
docker compose up --build -d --wait --wait-timeout 240
docker compose ps
