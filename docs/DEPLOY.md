`# Deploying PromptShield to Railway

PromptShield runs as one Docker container with SQLite on a persistent volume. Railway builds it from the
`Dockerfile` in this repo; `railway.json` sets the health check and restart policy.

What happens when the container starts (`scripts/start.sh` then `instrumentation.ts`):

1. The `/data` volume is created if missing and handed to the unprivileged `node` user (Railway mounts volumes as root).
2. The environment is validated. A bad variable stops the server with a message naming it.
3. Migrations run, then the idempotent seed. It inserts only what is missing, so restarts never duplicate data.
4. Knowledge Base chunks without a stored vector are embedded in the background. Vectors live in SQLite, so a restart re-embeds nothing.
5. The server listens on `0.0.0.0:$PORT`.

## 1. Push the repo to GitHub

Railway deploys from a GitHub repo. Make sure `.env` is **not** committed (it is in `.gitignore`).

## 2. Create the service

1. Go to <https://railway.com> and sign in with GitHub.
2. Click **New Project**, choose **Deploy from GitHub repo** and pick this repo.
3. Railway detects `railway.json` and builds with the `Dockerfile`. The first build takes about 5 minutes.

## 3. Add a volume (required)

Without a volume, every redeploy wipes scans, findings, accounts and the session secret.

1. In the service, open **Settings → Volumes → Add Volume**.
2. Set **Mount path** to `/data`.

## 4. Add variables

Open the service's **Variables** tab and add:

| Variable | Value | Required |
|---|---|---|
| `GROQ_API_KEY` | Your Groq key; comma-separate several for more throughput | At least one LLM key |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Your Gemini key; the sample apps use Gemini | At least one LLM key |
| `SESSION_SECRET` | 32+ random characters, e.g. from `openssl rand -base64 48` | Recommended |
| `APP_URL` | The public URL from step 5, e.g. `https://promptshield-production.up.railway.app` | Recommended |

These are already set by the image. Leave them alone unless you know why:
`DATABASE_URL=/data/promptshield.db`, `MODEL_CACHE_DIR=/data/.cache/models`, `HOSTNAME=0.0.0.0`.
Railway sets `PORT`. Every other variable is optional and documented in `.env.example`.

> Do not set `APP_ORIGIN`. Its default (`http://127.0.0.1:$PORT`) lets the scanner reach the sample apps inside the container.

## 5. Generate a domain

Open **Settings → Networking → Generate Domain**. Copy the URL into `APP_URL` (step 4). Changing a variable redeploys the service.

## 6. Verify

1. Open `https://<your-domain>/api/health`. You should see:
   ```json
   { "status": "ok", "database": true, "llm": [{ "provider": "groq", "reachable": true }, …], "embeddings": { "ready": true, … } }
   ```
   - `degraded` means the database is fine but no LLM provider answered. Check the keys.
   - The health check never spends tokens. It lists models and caches the result for 5 minutes.
2. Open `https://<your-domain>/welcome` and sign in to the Admin Portal (`admin` / `Admin@123`). For a public deployment, change the demo passwords in **Organization**.
3. Go to **Connect**, connect the Student Assistant, then **Run** the Quick demo suite. Results stream live.
4. Open the finished scan's **See report** button, then **Download**.

Then put the URL in the README's "Live demo" line.

## Keep it to one replica

SQLite is a single file on one volume, so run exactly **one** instance (`numReplicas: 1` in `railway.json`). Don't enable horizontal scaling.

## Common errors

| Symptom | Cause and fix |
|---|---|
| Deploy fails at **healthcheck** | Open **Deployments → View logs**. If you see `Invalid environment variables`, fix the variable it names. The first boot runs the seed (password hashing for ~200 accounts) and can take about 30 s; the healthcheck timeout is 120 s. |
| `SQLITE_CANTOPEN` or `EACCES /data` | No volume, or it isn't mounted at `/data`. Add it (step 3). |
| Data disappears after a redeploy | Same: the volume is missing or mounted elsewhere. |
| Everyone is logged out after a redeploy | `SESSION_SECRET` isn't set and the volume is missing. Set either; both is best. |
| Scans fail with `not on the target allowlist` | `APP_ORIGIN` was set to the public URL or `localhost`. Remove it. |
| `Cross-site requests … are not allowed` | You opened the app through a different domain than it was served on, e.g. a custom domain plus the Railway one. Add the other origin to `TRUSTED_ORIGINS`. |
| `The AI providers are rate-limited right now` | Free-tier limits. Wait a minute, lower concurrency in Run, or add more keys (comma-separated). |
| `All LLM providers failed … (timeout)` | A provider was slow. Raise `LLM_TIMEOUT_MS`, or add the other provider as a fallback. |
| Knowledge Base log says `using hashed embeddings` | The MiniLM model couldn't download or load. Search still works with the offline fallback. It retries on the next restart. |
| Live progress doesn't move, then appears all at once | A proxy is buffering. The stream already sends `X-Accel-Buffering: no` and a heartbeat every 15 s. Avoid adding a CDN in front. |

## Run the image locally (same as Railway)

```bash
docker build -t promptshield .
docker run --rm -p 8080:8080 -e PORT=8080 -v promptshield-data:/data --env-file .env promptshield
# then open http://localhost:8080/api/health
```

Your local `.env` may set `DATABASE_URL=./data/...` and `APP_ORIGIN=http://localhost:3000`. Delete those two lines from the file you pass to `--env-file`, or override them with `-e DATABASE_URL=/data/promptshield.db -e APP_ORIGIN=http://127.0.0.1:8080`.

## Fallback: run without Docker

This is the same production server, built once and run with Node 22.

```bash
npm ci
npm run build
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
cp -r drizzle datasets tests-library kb-import .next/standalone/
cd .next/standalone
PORT=8080 HOSTNAME=0.0.0.0 DATABASE_URL=/path/to/data/promptshield.db node --env-file=../../.env server.js
```

On Windows, copy with symlinks resolved (`cp -rL`). Delete `.next/standalone/.env` and `.next/standalone/data` before sharing that folder, because Next copies your local ones in.

To host it without Docker on Railway, use the Nixpacks builder instead: delete `railway.json`, set the start command to `npm run start`, and keep the `/data` volume and `DATABASE_URL=/data/promptshield.db`.
