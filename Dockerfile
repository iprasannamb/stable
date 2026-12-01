# PromptShield AI — production image.
# SQLite lives in /app/data (migrations auto-apply on boot). Mount a volume there to persist scans.
# Build:  docker build -t promptshield .
# Run:    docker run -p 3000:3000 -v promptshield-data:/app/data --env-file .env promptshield

FROM node:22-bookworm-slim AS deps
WORKDIR /app
# better-sqlite3 is a native module; these are needed only if no prebuilt binary matches.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Offline build: use the hashed-BoW embedding fallback so no model download is needed at build time.
ENV NEXT_TELEMETRY_DISABLED=1 EMBEDDINGS=hash
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.ts ./next.config.ts
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 3000
CMD ["npm", "run", "start"]
