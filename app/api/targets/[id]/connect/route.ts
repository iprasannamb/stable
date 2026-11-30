import { cookies } from "next/headers"
import { issueCredential, revokeCredentials } from "@/lib/apps/connections"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { ACTIVE_TARGET_COOKIE } from "@/lib/targets/active"
import { contextFor, errorResponse } from "@/lib/targets/http"
import { checkHealth } from "@/lib/targets/service"

/**
 * Connect (or reconnect) = issue a fresh app credential, then validate it with a health check that presents it.
 * If the app doesn't accept the credential, the connection is rolled back (credential revoked).
 */
export async function POST(request: Request, ctx: RouteContext<"/api/targets/[id]/connect">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    const { id } = await ctx.params
    const credential = issueCredential(db, id, auth.user.id)
    const health = await checkHealth({ ...contextFor(), actor: auth.user.id }, id)
    if (health.status !== "online") {
      revokeCredentials(db, id, auth.user.id)
      return Response.json({ connected: false, health, credential: null })
    }
    ;(await cookies()).set(ACTIVE_TARGET_COOKIE, id, { path: "/", maxAge: 31_536_000, sameSite: "lax" })
    return Response.json({ connected: true, health, credential })
  } catch (e) {
    return errorResponse(e, "targets:connect")
  }
}
