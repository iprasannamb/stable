import { db } from "@/lib/db"
import { errorResponse } from "@/lib/targets/http"
import { deleteSuite } from "@/lib/tests/service"
import { adminOnly } from "@/lib/auth/dal"

export async function DELETE(request: Request, ctx: RouteContext<"/api/suites/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    deleteSuite(db, (await ctx.params).id)
    return new Response(null, { status: 204 })
  } catch (e) {
    return errorResponse(e, "suites:delete")
  }
}
