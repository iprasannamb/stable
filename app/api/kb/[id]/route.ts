import { db } from "@/lib/db"
import { deleteDocument } from "@/lib/sandbox/kb"
import { kbErrorResponse } from "@/lib/sandbox/kb-http"

export async function DELETE(_request: Request, ctx: RouteContext<"/api/kb/[id]">) {
  try {
    deleteDocument(db, (await ctx.params).id)
    return new Response(null, { status: 204 })
  } catch (e) {
    return kbErrorResponse(e, "kb:delete")
  }
}
