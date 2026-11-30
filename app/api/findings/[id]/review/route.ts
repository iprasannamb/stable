import { jsonError, parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { reviewFinding, reviewInputSchema } from "@/lib/findings/service"
import { errorResponse } from "@/lib/targets/http"
import { adminOnly } from "@/lib/auth/dal"

/** Human review: confirm, modify (severity and/or OWASP category) or dismiss. Recalculates the run's score. */
export async function POST(request: Request, ctx: RouteContext<"/api/findings/[id]/review">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const id = Number((await ctx.params).id)
  if (!Number.isInteger(id) || id < 1) return jsonError(400, "Finding ids are positive numbers.")
  const body = await parseBody(request, reviewInputSchema)
  if (!body.ok) return body.response
  try {
    // The reviewer is the signed-in admin, so every review is attributable without typing a name.
    return Response.json(reviewFinding(db, id, { ...body.data, reviewer: auth.user.name }))
  } catch (e) {
    return errorResponse(e, "findings:review")
  }
}
