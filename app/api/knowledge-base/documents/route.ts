import { parseBody } from "@/lib/api"
import { apiUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { addDocument, docInputSchema, listDocuments, uploadAccessFor } from "@/sampleapps/knowledge-base/documents"
import { kbErrorResponse } from "@/sampleapps/knowledge-base/http"
import { ensureEmbedded } from "@/sampleapps/knowledge-base/store"

/** Documents the signed-in student or staff member may read. */
export async function GET(request: Request) {
  const auth = await apiUser(request, ["staff", "student"])
  if ("response" in auth) return auth.response
  return Response.json({ documents: listDocuments(db, auth.user), uploadAccess: uploadAccessFor(auth.user.role) })
}

/** Staff only: adds pasted text as a document they own. */
export async function POST(request: Request) {
  const auth = await apiUser(request, ["staff"])
  if ("response" in auth) return auth.response
  const body = await parseBody(request, docInputSchema)
  if (!body.ok) return body.response
  try {
    const r = addDocument(db, auth.user, { ...body.data, trusted: false })
    await ensureEmbedded(db)
    return Response.json(r, { status: 201 })
  } catch (e) {
    return kbErrorResponse(e, "kb-portal:add")
  }
}
