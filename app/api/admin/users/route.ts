import { listUsers } from "@/lib/admin/users"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"

/** Every account across the Student, Staff and Admin portals. */
export async function GET(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  return Response.json(listUsers(db))
}
