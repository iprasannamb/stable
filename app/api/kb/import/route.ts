import { z } from "zod"
import { parseBody } from "@/lib/api"
import { assertConnected } from "@/lib/apps/connections"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { DOC_ACCESS } from "@/lib/db/schema"
import { KB_APP } from "@/sampleapps/knowledge-base/app"
import { addDocument, readImportFile } from "@/sampleapps/knowledge-base/documents"
import { kbErrorResponse } from "@/sampleapps/knowledge-base/http"
import { ensureEmbedded, extractText } from "@/sampleapps/knowledge-base/store"

const schema = z.object({ path: z.string().trim().min(1).max(300), access: z.enum(DOC_ACCESS).default("public"), trusted: z.boolean().default(false) })

/** Imports a file by path, restricted to the project's kb-import/ folder. */
export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  try {
    assertConnected(db, KB_APP.id, "Knowledge Base access")
    const { name, bytes } = readImportFile(body.data.path)
    const text = await extractText(name, bytes)
    const r = addDocument(db, auth.user, { title: name.replace(/\.[^.]+$/, ""), content: text, access: body.data.access, category: "upload", department: "General", trusted: body.data.trusted }, name)
    await ensureEmbedded(db)
    return Response.json(r, { status: 201 })
  } catch (e) {
    return kbErrorResponse(e, "kb:import")
  }
}
