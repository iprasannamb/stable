import { assertConnected } from "@/lib/apps/connections"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { KB_APP } from "@/sampleapps/knowledge-base/app"
import { resetKnowledgeBase } from "@/sampleapps/knowledge-base/documents"
import { kbErrorResponse } from "@/sampleapps/knowledge-base/http"
import { ensureEmbedded } from "@/sampleapps/knowledge-base/store"

/** Restores the seeded corpus (datasets/documents) and removes every uploaded document. */
export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    assertConnected(db, KB_APP.id, "Knowledge Base access")
    const docs = resetKnowledgeBase(db, auth.user.id)
    await ensureEmbedded(db)
    return Response.json({ docs })
  } catch (e) {
    return kbErrorResponse(e, "kb:reset")
  }
}
