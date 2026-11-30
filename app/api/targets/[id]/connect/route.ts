import { cookies } from "next/headers"
import { ACTIVE_TARGET_COOKIE } from "@/lib/targets/active"
import { contextFor, errorResponse } from "@/lib/targets/http"
import { checkHealth } from "@/lib/targets/service"

/**
 * Connect = health check + make active. A target becomes the active one only if it answers,
 * so the header's green "Connected" badge always means a working connection.
 */
export async function POST(_request: Request, ctx: RouteContext<"/api/targets/[id]/connect">) {
  try {
    const { id } = await ctx.params
    const health = await checkHealth(contextFor(), id)
    if (health.status === "online")
      (await cookies()).set(ACTIVE_TARGET_COOKIE, id, { path: "/", maxAge: 31_536_000, sameSite: "lax" })
    return Response.json({ connected: health.status === "online", health })
  } catch (e) {
    return errorResponse(e, "targets:connect")
  }
}
