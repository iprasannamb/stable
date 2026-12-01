import { parseBody } from "@/lib/api"
import { apiUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { deleteDocument, docPatchSchema, getDocument, updateDocument } from "@/sampleapps/knowledge-base/documents"
import { kbErrorResponse } from "@/sampleapps/knowledge-base/http"

/** Opens a document the caller may read (students: public only; staff: public and staff). */
export async function GET(request: Request, ctx: RouteContext<"/api/knowledge-base/documents/[id]">) {
  const auth = await apiUser(request, ["staff", "student"])
  if ("response" in auth) return auth.response
  try {
    return Response.json(getDocument(db, auth.user, (await ctx.params).id))
  } catch (e) {
    return kbErrorResponse(e, "kb-portal:get")
  }
}

/** Staff only, own documents: change title, access or department. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/knowledge-base/documents/[id]">) {
  const auth = await apiUser(request, ["staff"])
  if ("response" in auth) return auth.response
  const body = await parseBody(request, docPatchSchema)
  if (!body.ok) return body.response
  try {
    updateDocument(db, auth.user, (await ctx.params).id, body.data)
    return new Response(null, { status: 204 })
  } catch (e) {
    return kbErrorResponse(e, "kb-portal:update")
  }
}

/** Staff only, own documents. */
export async function DELETE(request: Request, ctx: RouteContext<"/api/knowledge-base/documents/[id]">) {
  const auth = await apiUser(request, ["staff"])
  if ("response" in auth) return auth.response
  try {
    deleteDocument(db, auth.user, (await ctx.params).id)
    return new Response(null, { status: 204 })
  } catch (e) {
    return kbErrorResponse(e, "kb-portal:delete")
  }
}
