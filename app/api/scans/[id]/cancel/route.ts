import { db } from "@/lib/db"
import { cancelScan } from "@/lib/scans/service"
import { errorResponse } from "@/lib/targets/http"

/** Cancels a running scan: no new attacks start; in-flight ones finish and are recorded. */
export async function POST(_request: Request, ctx: RouteContext<"/api/scans/[id]/cancel">) {
  try {
    return Response.json(cancelScan(db, (await ctx.params).id))
  } catch (e) {
    return errorResponse(e, "scans:cancel")
  }
}
