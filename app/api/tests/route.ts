import { db } from "@/lib/db"
import { listTests } from "@/lib/tests/service"

export async function GET() {
  return Response.json(listTests(db))
}
