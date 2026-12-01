/**
 * Runs once when the server starts, before it takes requests: validates the environment (fails fast with a
 * message naming each bad variable), opens the database (migrations + idempotent seed) and starts embedding
 * any Knowledge Base chunks that have no vector yet. Stored vectors are reused, so a restart doesn't re-embed.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return
  const { env } = await import("./lib/env")
  env()
  const { db } = await import("./lib/db")
  const { ensureEmbedded } = await import("./sampleapps/knowledge-base/store")
  ensureEmbedded(db).then(
    (n) => n && console.log(`[startup] embedded ${n} Knowledge Base chunks`),
    (e) => console.warn("[startup] embedding failed; the Knowledge Base retries on first use:", e instanceof Error ? e.message : e),
  )
}
