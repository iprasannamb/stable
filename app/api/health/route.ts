import { sql } from "drizzle-orm"
import { connection } from "next/server"
import pkg from "@/package.json"
import { db } from "@/lib/db"
import { env } from "@/lib/env"
import { llmProviders } from "@/lib/llm"
import { embeddingStatus } from "@/sampleapps/knowledge-base/store"

/**
 * Public health check (Railway's healthcheck path). 200 when the database answers, 503 when it doesn't.
 * LLM reachability lists models (no tokens spent) and is cached for 5 minutes, so frequent checks stay free.
 */
const PING: Record<string, (key: string) => Promise<Response>> = {
  groq: (key) => fetch("https://api.groq.com/openai/v1/models", { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(3000) }),
  gemini: (key) => fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(3000) }),
}
let reach: { at: number; result: Promise<Record<string, boolean>> } | undefined

function llmReachability() {
  if (reach && Date.now() - reach.at < 5 * 60_000) return reach.result
  const e = env()
  const keys: Record<string, string | undefined> = { groq: e.GROQ_API_KEY[0], gemini: e.GOOGLE_GENERATIVE_AI_API_KEY[0] }
  const result = Promise.all(
    llmProviders().map(async (p) => [p.name, await PING[p.name]?.(keys[p.name] ?? "").then((r) => r.ok, () => false)] as const),
  ).then(Object.fromEntries)
  reach = { at: Date.now(), result }
  return result
}

export async function GET() {
  await connection() // always live: never prerendered at build time
  let database = false
  try {
    database = db.get<{ ok: number }>(sql`select 1 as ok`)?.ok === 1
  } catch (e) {
    console.error("[health] database", e)
  }
  const providers = llmProviders()
  const reachable = await llmReachability()
  const embeddings = database ? embeddingStatus(db) : null
  const body = {
    status: !database ? "down" : providers.some((p) => reachable[p.name]) ? "ok" : "degraded",
    version: pkg.version,
    commit: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    database,
    llm: providers.map((p) => ({ provider: p.name, reachable: !!reachable[p.name] })), // public: no models or key counts,
    embeddings: embeddings && { ready: embeddings.chunks > 0 && !embeddings.byModel.pending, ...embeddings },
  }
  return Response.json(body, { status: database ? 200 : 503, headers: { "cache-control": "no-store" } })
}
