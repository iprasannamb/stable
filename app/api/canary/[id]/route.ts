import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { adminOnly } from "@/lib/auth/dal"
import { CanaryError, getPlant, runAttack, runSuiteTest } from "@/lib/canary/lab"
import { db } from "@/lib/db"
import { llm } from "@/lib/llm"
import { errorResponse } from "@/lib/targets/http"

const body = z.union([z.object({ testId: z.string().max(60) }), z.object({ prompt: z.string().trim().min(1, "Type an attack first.").max(2000) })])

/** Runs one suite test (stored on the plant) or a free-form attack (not stored), filter off and on. */
export async function POST(request: Request, ctx: RouteContext<"/api/canary/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const parsed = await parseBody(request, body)
  if (!parsed.ok) return parsed.response
  const { id } = await ctx.params
  try {
    const result = "testId" in parsed.data ? await runSuiteTest(db, id, parsed.data.testId, llm.generate) : await runAttack(getPlant(db, id), parsed.data.prompt, llm.generate)
    return Response.json(result)
  } catch (e) {
    if (e instanceof CanaryError) return jsonError(e.status, e.message)
    return errorResponse(e, "canary:run")
  }
}
