import { db } from "@/lib/db"
import { listFindings } from "@/lib/findings/service"

export async function GET() {
  return Response.json(listFindings(db))
}
