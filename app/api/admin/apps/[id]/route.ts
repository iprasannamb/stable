import { eq } from "drizzle-orm"
import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { auditLog, targets } from "@/lib/db/schema"

const schema = z.object({ secureModeDefault: z.boolean() })

/** System configuration: the guardrail mode students and staff get in production (scans choose their own). */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/apps/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  const { id } = await ctx.params
  const row = db.select({ id: targets.id }).from(targets).where(eq(targets.id, id)).get()
  if (!row) return jsonError(404, "That application doesn't exist.")
  db.update(targets).set({ secureModeDefault: body.data.secureModeDefault }).where(eq(targets.id, id)).run()
  db.insert(auditLog).values({ actor: auth.user.id, entity: "app_settings", entityId: id, action: "update", detail: body.data }).run()
  return new Response(null, { status: 204 })
}
