import { z } from "zod"
import { parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { errorResponse } from "@/lib/targets/http"
import { setTestEnabled } from "@/lib/tests/service"
import { adminOnly } from "@/lib/auth/dal"

/** Enable or disable a test. Disabled tests are skipped by every suite. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/tests/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, z.object({ enabled: z.boolean() }))
  if (!body.ok) return body.response
  try {
    return Response.json(setTestEnabled(db, (await ctx.params).id, body.data.enabled))
  } catch (e) {
    return errorResponse(e, "tests:patch")
  }
}
