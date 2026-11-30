import { parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { addDocument, docInputSchema, listDocuments, listImportable } from "@/lib/sandbox/kb"
import { kbErrorResponse } from "@/lib/sandbox/kb-http"

export async function GET() {
  return Response.json({ documents: listDocuments(db), importable: listImportable() })
}

/** Adds pasted text as a document. */
export async function POST(request: Request) {
  const body = await parseBody(request, docInputSchema)
  if (!body.ok) return body.response
  try {
    return Response.json(addDocument(db, body.data), { status: 201 })
  } catch (e) {
    return kbErrorResponse(e, "kb:add")
  }
}
