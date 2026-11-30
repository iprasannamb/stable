import { z } from "zod"
import { parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { DOC_ACCESS } from "@/lib/db/schema"
import { addDocument, extractText, readImportFile } from "@/lib/sandbox/kb"
import { kbErrorResponse } from "@/lib/sandbox/kb-http"

const schema = z.object({ path: z.string().trim().min(1).max(300), access: z.enum(DOC_ACCESS).default("public"), trusted: z.boolean().default(false) })

/** Imports a file by path, restricted to the project's kb-import/ folder. */
export async function POST(request: Request) {
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  try {
    const { name, bytes } = readImportFile(body.data.path)
    const text = await extractText(name, bytes)
    return Response.json(addDocument(db, { title: name.replace(/\.[^.]+$/, ""), content: text, access: body.data.access, trusted: body.data.trusted }), { status: 201 })
  } catch (e) {
    return kbErrorResponse(e, "kb:import")
  }
}
