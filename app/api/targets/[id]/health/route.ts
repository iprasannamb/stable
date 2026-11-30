import { contextFor, errorResponse } from "@/lib/targets/http"
import { checkHealth } from "@/lib/targets/service"

/** Runs a health check (capability probe) and stores the status and latency on the target. */
export async function POST(request: Request, ctx: RouteContext<"/api/targets/[id]/health">) {
  try {
    return Response.json(await checkHealth(contextFor(request), (await ctx.params).id))
  } catch (e) {
    return errorResponse(e, "targets:health")
  }
}
