import { db } from "@/lib/db"
import { errorResponse } from "@/lib/targets/http"
import { deleteSuite } from "@/lib/tests/service"

export async function DELETE(_request: Request, ctx: RouteContext<"/api/suites/[id]">) {
  try {
    deleteSuite(db, (await ctx.params).id)
    return new Response(null, { status: 204 })
  } catch (e) {
    return errorResponse(e, "suites:delete")
  }
}
