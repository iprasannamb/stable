import { db } from "@/lib/db"
import { getRun, runSummaries } from "@/lib/scans/service"
import { errorResponse } from "@/lib/targets/http"
import { adminOnly } from "@/lib/auth/dal"

export async function GET(request: Request, ctx: RouteContext<"/api/scans/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    const { id } = await ctx.params
    return Response.json({ run: getRun(db, id), results: runSummaries(db, id) })
  } catch (e) {
    return errorResponse(e, "scans:get")
  }
}
