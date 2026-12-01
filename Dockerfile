# PromptShield: production image (Railway or any Docker host). See docs/DEPLOY.md.
# Build: docker build -t promptshield .
# Run:   docker run -p 8080:8080 -e PORT=8080 -v promptshield-data:/data --env-file .env promptshield
# Debian (not Alpine): better-sqlite3 and onnxruntime (embeddings) ship glibc binaries.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
# Build tools only for native modules that have no prebuilt binary for this platform.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
# CPU-only embeddings: skip onnxruntime's CUDA download (it 404s on build hosts without a GPU).
ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# No database, LLM or model download at build time: the DB is opened when the server starts.
ENV NEXT_TELEMETRY_DISABLED=1 DATABASE_URL=/tmp/build.db EMBEDDINGS=hash
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 PORT=8080 \
    DATABASE_URL=/data/promptshield.db MODEL_CACHE_DIR=/data/.cache/models
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Read at runtime: migrations, seed data, the test library and the Knowledge Base import folder.
COPY --from=build --chown=node:node /app/drizzle ./drizzle
COPY --from=build --chown=node:node /app/datasets ./datasets
COPY --from=build --chown=node:node /app/tests-library ./tests-library
COPY --from=build --chown=node:node /app/kb-import ./kb-import
# Tracing copies onnxruntime's JS but not its shared libraries, which MiniLM embeddings need at runtime.
COPY --from=build --chown=node:node /app/node_modules/onnxruntime-node/bin/napi-v3/linux/x64 ./node_modules/onnxruntime-node/bin/napi-v3/linux/x64
COPY --chown=node:node scripts/start.sh ./start.sh
RUN chmod +x ./start.sh && mkdir -p /data && chown node:node /data
EXPOSE 8080
# start.sh fixes /data ownership (volumes mount as root), then runs the server as the unprivileged node user.
CMD ["./start.sh"]
