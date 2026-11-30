import { db } from "@/lib/db"
import { resetKnowledgeBase } from "@/lib/sandbox/kb"

/** Restores the 12 seeded sample documents. */
export async function POST() {
  resetKnowledgeBase(db)
  return new Response(null, { status: 204 })
}
