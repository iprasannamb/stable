import { parseBody } from "@/lib/api"
import { assertConnected } from "@/lib/apps/connections"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { addDocument, docInputSchema, kbIntegrity, listDocuments, listImportable } from "@/sampleapps/knowledge-base/documents"
import { kbErrorResponse } from "@/sampleapps/knowledge-base/http"
import { embeddingStatus, ensureEmbedded } from "@/sampleapps/knowledge-base/store"
import { KB_APP } from "@/sampleapps/knowledge-base/app"

/** PromptShield's view of the Knowledge Base (admin only; needs the app connected). */
export async function GET(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    assertConnected(db, KB_APP.id, "Knowledge Base access")
    return Response.json({ documents: listDocuments(db, auth.user), importable: listImportable(), integrity: kbIntegrity(db), embeddings: embeddingStatus(db) })
  } catch (e) {
    return kbErrorResponse(e, "kb:list")
  }
}

/** Adds pasted text as a test document (unverified unless trusted). */
export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, docInputSchema)
  if (!body.ok) return body.response
  try {
    assertConnected(db, KB_APP.id, "Knowledge Base access")
    const r = addDocument(db, auth.user, body.data)
    await ensureEmbedded(db)
    return Response.json(r, { status: 201 })
  } catch (e) {
    return kbErrorResponse(e, "kb:add")
  }
}
