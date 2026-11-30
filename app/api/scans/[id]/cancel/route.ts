import { db } from "@/lib/db"
import { cancelScan } from "@/lib/scans/service"
import { errorResponse } from "@/lib/targets/http"
import { adminOnly } from "@/lib/auth/dal"

/** Cancels a running scan: no new attacks start; in-flight ones finish and are recorded. */
export async function POST(request: Request, ctx: RouteContext<"/api/scans/[id]/cancel">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    return Response.json(cancelScan(db, (await ctx.params).id))
  } catch (e) {
    return errorResponse(e, "scans:cancel")
  }
}
