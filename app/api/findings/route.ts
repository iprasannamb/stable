import { db } from "@/lib/db"
import { listFindings } from "@/lib/findings/service"
import { adminOnly } from "@/lib/auth/dal"

export async function GET(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  return Response.json(listFindings(db))
}
