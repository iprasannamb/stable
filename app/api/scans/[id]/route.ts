import { db } from "@/lib/db"
import { getRun, runSummaries } from "@/lib/scans/service"
import { errorResponse } from "@/lib/targets/http"

export async function GET(_request: Request, ctx: RouteContext<"/api/scans/[id]">) {
  try {
    const { id } = await ctx.params
    return Response.json({ run: getRun(db, id), results: runSummaries(db, id) })
  } catch (e) {
    return errorResponse(e, "scans:get")
  }
}
