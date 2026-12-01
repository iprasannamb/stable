import { apiUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { handleUpload } from "@/sampleapps/knowledge-base/http"

/** Staff only: uploads .md, .txt or .pdf files they will own. */
export async function POST(request: Request) {
  const auth = await apiUser(request, ["staff"])
  if ("response" in auth) return auth.response
  return handleUpload(db, request, auth.user)
}
