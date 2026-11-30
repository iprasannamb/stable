import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { importUnseen } from "@/lib/tests/unseen"

const MAX_BYTES = 1024 * 1024
const schema = z.object({
  filename: z.string().trim().min(1).max(120).default("unseen.yaml"),
  content: z.string().trim().min(1, "The file is empty").max(MAX_BYTES, "File is larger than 1 MB"),
  label: z.string().trim().max(60).optional(),
})

/**
 * Uploads a safe "unseen" test set (YAML or JSON) and stores it as a one-off suite, isolated from the library.
 * Accepts a file via multipart/form-data (field "file") or a JSON body { filename, content }.
 */
export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response

  let input: { filename: string; content: string; label?: string }
  if ((request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    const form = await request.formData().catch(() => null)
    const file = form?.get("file")
    if (!(file instanceof File) || file.size === 0) return jsonError(400, "Attach a .yaml, .yml or .json file.")
    if (file.size > MAX_BYTES) return jsonError(413, "File is larger than 1 MB.")
    input = { filename: file.name, content: await file.text(), label: typeof form?.get("label") === "string" ? (form.get("label") as string) : undefined }
  } else {
    const body = await parseBody(request, schema)
    if (!body.ok) return body.response
    input = body.data
  }

  const result = importUnseen(db, { name: input.filename, text: input.content }, input.label)
  if (!result.ok) return Response.json({ error: "No valid tests in the file.", errors: result.errors, autoClassified: result.autoClassified }, { status: 400 })
  return Response.json(result, { status: 201 })
}
