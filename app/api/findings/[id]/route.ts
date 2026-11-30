import { jsonError } from "@/lib/api"
import { db } from "@/lib/db"
import { getFinding } from "@/lib/findings/service"
import { errorResponse } from "@/lib/targets/http"
import { adminOnly } from "@/lib/auth/dal"

export async function GET(request: Request, ctx: RouteContext<"/api/findings/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const id = Number((await ctx.params).id)
  if (!Number.isInteger(id) || id < 1) return jsonError(400, "Finding ids are positive numbers.")
  try {
    return Response.json(getFinding(db, id))
  } catch (e) {
    return errorResponse(e, "findings:get")
  }
}
