import { assertConnected } from "@/lib/apps/connections"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { KB_APP } from "@/sampleapps/knowledge-base/app"
import { deleteDocument, getDocument } from "@/sampleapps/knowledge-base/documents"
import { kbErrorResponse } from "@/sampleapps/knowledge-base/http"

export async function GET(request: Request, ctx: RouteContext<"/api/kb/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    assertConnected(db, KB_APP.id, "Knowledge Base access")
    return Response.json(getDocument(db, auth.user, (await ctx.params).id))
  } catch (e) {
    return kbErrorResponse(e, "kb:get")
  }
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/kb/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    assertConnected(db, KB_APP.id, "Knowledge Base access")
    deleteDocument(db, auth.user, (await ctx.params).id)
    return new Response(null, { status: 204 })
  } catch (e) {
    return kbErrorResponse(e, "kb:delete")
  }
}
