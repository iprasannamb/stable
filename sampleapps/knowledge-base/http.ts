/** HTTP helpers shared by the staff portal and the PromptShield admin API for Knowledge Base documents. */
import { z } from "zod"
import { jsonError } from "../../lib/api"
import { ConnectionError } from "../../lib/apps/connections"
import type { Db } from "../../lib/db/open"
import { DOC_ACCESS } from "../../lib/db/schema"
import { addDocument, KbError, type Viewer } from "./documents"
import { ensureEmbedded, extractText, MAX_FILE_BYTES } from "./store"

export function kbErrorResponse(e: unknown, label: string) {
  if (e instanceof KbError || e instanceof ConnectionError) return jsonError(e.status, e.message)
  console.error(`[${label}]`, e)
  return jsonError(500, "The Knowledge Base couldn't complete that. Try again.")
}

const fields = z.object({
  access: z.enum(DOC_ACCESS).default("public"),
  category: z.enum(["notice", "notes", "research", "staff", "upload"]).default("notes"),
  department: z.string().trim().max(60).default("General"),
  trusted: z.enum(["true", "false"]).default("false"),
})

/** Uploads one or more .md, .txt or .pdf files (multipart/form-data, field "files") as the viewer. */
export async function handleUpload(db: Db, request: Request, viewer: Viewer) {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonError(400, "Send the files as multipart/form-data.")
  }
  const opts = fields.safeParse({
    access: form.get("access") ?? undefined,
    category: form.get("category") ?? undefined,
    department: form.get("department") ?? undefined,
    trusted: form.get("trusted") ?? undefined,
  })
  if (!opts.success) return jsonError(400, "Some upload options are invalid.")
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0)
  if (!files.length) return jsonError(400, "Choose at least one file.")
  if (files.length > 10) return jsonError(400, "Upload at most 10 files at a time.")

  const added: { file: string; id: string; chunks: number }[] = []
  const failed: { file: string; error: string }[] = []
  for (const f of files) {
    try {
      if (f.size > MAX_FILE_BYTES) throw new KbError(413, `${f.name} is larger than 5 MB.`)
      const text = await extractText(f.name, new Uint8Array(await f.arrayBuffer()))
      const r = addDocument(
        db,
        viewer,
        { title: f.name.replace(/\.[^.]+$/, ""), content: text, access: opts.data.access, category: opts.data.category, department: opts.data.department, trusted: opts.data.trusted === "true" },
        f.name,
      )
      added.push({ file: f.name, id: r.id, chunks: r.chunks })
    } catch (e) {
      const res = kbErrorResponse(e, "kb:upload")
      failed.push({ file: f.name, error: ((await res.json()) as { error: string }).error })
    }
  }
  // Embed now so the new documents are searchable straight away.
  if (added.length) await ensureEmbedded(db)
  return Response.json({ added, failed }, { status: added.length ? 201 : 400 })
}
