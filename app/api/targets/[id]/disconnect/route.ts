import { cookies } from "next/headers"
import { jsonError } from "@/lib/api"
import { ConnectionError, connectionInfo, revokeCredentials } from "@/lib/apps/connections"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { ACTIVE_TARGET_COOKIE } from "@/lib/targets/active"
import { errorResponse } from "@/lib/targets/http"

/**
 * Disconnect = revoke the app credential. Scans and PromptShield's Knowledge Base access stop at once;
 * the app's data, past runs, findings and reports are kept.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/targets/[id]/disconnect">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    const { id } = await ctx.params
    revokeCredentials(db, id, auth.user.id)
    const jar = await cookies()
    if (jar.get(ACTIVE_TARGET_COOKIE)?.value === id) jar.delete(ACTIVE_TARGET_COOKIE)
    return Response.json({ disconnected: true, connection: connectionInfo(db, id) })
  } catch (e) {
    if (e instanceof ConnectionError) return jsonError(e.status, e.message)
    return errorResponse(e, "targets:disconnect")
  }
}
