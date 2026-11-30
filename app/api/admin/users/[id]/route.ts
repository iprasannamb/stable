import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { setUserActive, UserAdminError } from "@/lib/admin/users"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"

const schema = z.object({ active: z.boolean() })

/** Enables or disables an account. Disabling ends its sessions immediately. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/users/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  try {
    setUserActive(db, (await ctx.params).id, body.data.active, auth.user.id)
    return new Response(null, { status: 204 })
  } catch (e) {
    if (e instanceof UserAdminError) return jsonError(e.status, e.message)
    throw e
  }
}
