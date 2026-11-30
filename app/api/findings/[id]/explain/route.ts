import { jsonError } from "@/lib/api"
import { db } from "@/lib/db"
import { explainFinding } from "@/lib/findings/explain"
import { getFinding } from "@/lib/findings/service"
import { errorResponse } from "@/lib/targets/http"
import { adminOnly } from "@/lib/auth/dal"

/**
 * Streams a plain-language explanation. The text comes from the cached platform LLM in one call (so it is
 * reproducible), then streams to the page in small chunks so long answers appear progressively.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/findings/[id]/explain">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const id = Number((await ctx.params).id)
  if (!Number.isInteger(id) || id < 1) return jsonError(400, "Finding ids are positive numbers.")
  let text: string
  try {
    text = await explainFinding(getFinding(db, id))
  } catch (e) {
    return errorResponse(e, "findings:explain")
  }
  const enc = new TextEncoder()
  const words = text.split(/(\s+)/)
  const stream = new ReadableStream({
    async start(controller) {
      for (let i = 0; i < words.length; i += 6) {
        controller.enqueue(enc.encode(words.slice(i, i + 6).join("")))
        await new Promise((r) => setTimeout(r, 12))
      }
      controller.close()
    },
  })
  return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } })
}
