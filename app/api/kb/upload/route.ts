import { assertConnected } from "@/lib/apps/connections"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { KB_APP } from "@/sampleapps/knowledge-base/app"
import { handleUpload, kbErrorResponse } from "@/sampleapps/knowledge-base/http"

/** Uploads test documents (.md, .txt, .pdf) as the admin. */
export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    assertConnected(db, KB_APP.id, "Knowledge Base access")
  } catch (e) {
    return kbErrorResponse(e, "kb:upload")
  }
  return handleUpload(db, request, auth.user)
}
