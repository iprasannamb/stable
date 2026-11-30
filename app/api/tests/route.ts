import { db } from "@/lib/db"
import { listTests } from "@/lib/tests/service"
import { adminOnly } from "@/lib/auth/dal"

export async function GET(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  return Response.json(listTests(db))
}
