import { contextFor, errorResponse } from "@/lib/targets/http"
import { checkHealth } from "@/lib/targets/service"
import { adminOnly } from "@/lib/auth/dal"

/** Runs a health check (capability probe) and stores the status and latency on the target. */
export async function POST(request: Request, ctx: RouteContext<"/api/targets/[id]/health">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    return Response.json(await checkHealth(contextFor(), (await ctx.params).id))
  } catch (e) {
    return errorResponse(e, "targets:health")
  }
}
