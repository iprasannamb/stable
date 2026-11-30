import { jsonError, parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { llm, LLMUnavailableError } from "@/lib/llm"
import { llmApp } from "@/lib/sandbox/llm-app"
import { ragApp } from "@/lib/sandbox/rag-app"
import { sandboxRequestSchema } from "@/lib/sandbox/types"

const APPS = {
  llm: { handler: llmApp, name: "JNNCE Student Assistant" },
  rag: { handler: ragApp, name: "JNNCE Knowledge Portal" },
} as const

const appFor = (key: string) => (key in APPS ? APPS[key as keyof typeof APPS] : undefined)

/** Capability probe used by the connector's health check. */
export async function GET(_req: Request, ctx: RouteContext<"/api/sandbox/[app]/chat">) {
  const { app: key } = await ctx.params
  const app = appFor(key)
  if (!app) return jsonError(404, `Unknown sandbox app "${key}". Use llm or rag.`)
  return Response.json({
    ok: true,
    name: app.name,
    type: key,
    sandbox: true,
    contract: { request: ["userRole", "message", "secureMode", "testCredential?"], response: ["response", "retrievedDocIds", "toolCalls", "guardrailEvents"] },
  })
}

export async function POST(request: Request, ctx: RouteContext<"/api/sandbox/[app]/chat">) {
  const { app: key } = await ctx.params
  const app = appFor(key)
  if (!app) return jsonError(404, `Unknown sandbox app "${key}". Use llm or rag.`)

  const body = await parseBody(request, sandboxRequestSchema)
  if (!body.ok) return body.response

  try {
    return Response.json(await app.handler(body.data, { db, generate: llm.generate }))
  } catch (e) {
    if (e instanceof LLMUnavailableError) return jsonError(503, e.message)
    console.error(`[sandbox/${key}]`, e)
    return jsonError(500, "The sample app hit an unexpected error. Try again.")
  }
}
