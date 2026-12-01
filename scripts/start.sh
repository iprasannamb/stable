#!/bin/sh
# Container entrypoint. The server's startup hook (instrumentation.ts) validates the environment, runs migrations,
# runs the idempotent seed and starts embedding, all before it accepts requests.
set -e
DATA_DIR="$(dirname "${DATABASE_URL:-/data/promptshield.db}")"
mkdir -p "$DATA_DIR"
if [ "$(id -u)" = "0" ]; then
  # Railway mounts volumes owned by root: hand the folder to the app user, then drop privileges.
  chown -R node:node "$DATA_DIR"
  exec setpriv --reuid=node --regid=node --init-groups node server.js
fi
exec node server.js
