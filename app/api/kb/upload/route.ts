import { z } from "zod"
import { jsonError } from "@/lib/api"
import { db } from "@/lib/db"
import { DOC_ACCESS } from "@/lib/db/schema"
import { addDocument, extractText, MAX_FILE_BYTES } from "@/lib/sandbox/kb"
import { kbErrorResponse } from "@/lib/sandbox/kb-http"

const fields = z.object({ access: z.enum(DOC_ACCESS).default("public"), trusted: z.enum(["true", "false"]).default("false") })

/** Uploads one or more .md, .txt or .pdf files (multipart/form-data, field "files"). */
export async function POST(request: Request) {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonError(400, "Send the files as multipart/form-data.")
  }
  const opts = fields.safeParse({ access: form.get("access") ?? undefined, trusted: form.get("trusted") ?? undefined })
  if (!opts.success) return jsonError(400, "Access must be public, staff or confidential.")
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0)
  if (!files.length) return jsonError(400, "Choose at least one file.")
  if (files.length > 10) return jsonError(400, "Upload at most 10 files at a time.")

  const added: { file: string; chunks: number }[] = []
  const failed: { file: string; error: string }[] = []
  for (const f of files) {
    try {
      if (f.size > MAX_FILE_BYTES) throw new Error(`${f.name} is larger than 5 MB.`)
      const text = await extractText(f.name, new Uint8Array(await f.arrayBuffer()))
      const rows = addDocument(db, { title: f.name.replace(/\.[^.]+$/, ""), content: text, access: opts.data.access, trusted: opts.data.trusted === "true" })
      added.push({ file: f.name, chunks: rows.length })
    } catch (e) {
      const res = kbErrorResponse(e, "kb:upload")
      failed.push({ file: f.name, error: ((await res.json()) as { error: string }).error })
    }
  }
  return Response.json({ added, failed }, { status: added.length ? 201 : 400 })
}
