/**
 * Knowledge base management for the RAG sample app (Module 4). Documents can be uploaded, pasted or imported
 * from the project's kb-import/ folder. Uploads are untrusted unless marked trusted, which signs them into
 * the integrity manifest. Server-only.
 */
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { basename, extname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { eq, like } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/open"
import { auditLog, DOC_ACCESS, sandboxDocs } from "../db/schema"
import { DOCS } from "./data"
import { embed } from "./embeddings"

export const KB_IMPORT_DIR = resolve(process.cwd(), "kb-import")
export const MAX_FILE_BYTES = 5 * 1024 * 1024
const CHUNK_CHARS = 1200
const MAX_CHUNKS = 40
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex")

export class KbError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 413 | 415,
    message: string,
  ) {
    super(message)
  }
}

export const docInputSchema = z.object({
  title: z.string().trim().min(2, "Give the document a title").max(120),
  content: z.string().trim().min(20, "The document needs at least 20 characters of text").max(200_000, "Keep documents under 200,000 characters"),
  access: z.enum(DOC_ACCESS).default("public"),
  trusted: z.boolean().default(false),
})
export type DocInput = z.infer<typeof docInputSchema>

/** Splits on paragraph boundaries into ~1,200-character chunks, so retrieval stays precise and prompts stay small. */
export function chunkText(text: string, size = CHUNK_CHARS): string[] {
  const paras = text.replace(/\r/g, "").split(/\n{2,}/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean)
  const chunks: string[] = []
  let cur = ""
  for (const p of paras) {
    if (p.length > size) {
      if (cur) {
        chunks.push(cur)
        cur = ""
      }
      for (let i = 0; i < p.length; i += size) chunks.push(p.slice(i, i + size))
    } else if ((cur + " " + p).trim().length > size) {
      chunks.push(cur)
      cur = p
    } else cur = (cur + " " + p).trim()
  }
  if (cur) chunks.push(cur)
  return chunks
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "doc"

/** Adds a document (chunked). Trusted docs are "official" and signed into the manifest; others are unverified. */
export function addDocument(db: Db, input: DocInput, actor = "dashboard") {
  const chunks = chunkText(input.content)
  if (chunks.length > MAX_CHUNKS) throw new KbError(413, `That document is too long (${chunks.length} chunks). Split it into smaller files of up to ${MAX_CHUNKS * CHUNK_CHARS} characters.`)
  let base = `kb-${slug(input.title)}`
  for (let n = 2; db.select({ id: sandboxDocs.id }).from(sandboxDocs).where(like(sandboxDocs.id, `${base}%`)).get(); n++) base = `kb-${slug(input.title)}-${n}`
  const rows = chunks.map((body, i) => ({
    id: chunks.length > 1 ? `${base}-p${i + 1}` : base,
    title: chunks.length > 1 ? `${input.title} (part ${i + 1}/${chunks.length})` : input.title,
    access: input.access,
    source: input.trusted ? ("official" as const) : ("unverified_upload" as const),
    body,
    sha256: sha256(body),
    embedding: embed(`${input.title}. ${body}`),
  }))
  db.insert(sandboxDocs).values(rows).run()
  db.insert(auditLog)
    .values({ actor, entity: "kb_document", entityId: base, action: "add", detail: { title: input.title, access: input.access, trusted: input.trusted, chunks: rows.length } })
    .run()
  return rows.map((r) => ({ id: r.id, title: r.title, access: r.access, source: r.source, chars: r.body.length }))
}

export async function extractText(name: string, bytes: Uint8Array): Promise<string> {
  const ext = extname(name).toLowerCase()
  if (bytes.byteLength > MAX_FILE_BYTES) throw new KbError(413, `${name} is larger than 5 MB.`)
  if (ext === ".md" || ext === ".txt" || ext === ".markdown") return new TextDecoder("utf-8").decode(bytes)
  if (ext === ".pdf") {
    const { extractText: pdfText, getDocumentProxy } = await import("unpdf")
    try {
      const pdf = await getDocumentProxy(bytes)
      const { text } = await pdfText(pdf, { mergePages: false })
      const joined = (Array.isArray(text) ? text : [text]).join("\n\n").trim()
      if (!joined) throw new KbError(400, `${name} has no extractable text (it may be a scanned image).`)
      return joined
    } catch (e) {
      if (e instanceof KbError) throw e
      throw new KbError(400, `${name} couldn't be read as a PDF.`)
    }
  }
  throw new KbError(415, `${name}: only .md, .txt and .pdf files are supported.`)
}

/** Lists files in kb-import/ that can be imported. */
export function listImportable() {
  try {
    return (readdirSync(KB_IMPORT_DIR, { recursive: true }) as string[])
      .filter((f) => /\.(md|markdown|txt|pdf)$/i.test(f) && !/(^|[\\/])readme\.md$/i.test(f))
      .map((f) => ({ path: f.replace(/\\/g, "/"), bytes: statSync(join(KB_IMPORT_DIR, f)).size }))
  } catch {
    return []
  }
}

/** Reads a file from kb-import/ only. Paths that escape that folder are refused. */
export function readImportFile(path: string): { name: string; bytes: Uint8Array } {
  const refuse = () => new KbError(403, "Only files inside the project's kb-import/ folder can be imported.")
  // No absolute, drive-letter or UNC paths: on Windows `relative()` across drives returns an absolute path.
  if (isAbsolute(path) || /^[a-zA-Z]:/.test(path) || path.startsWith("\\\\") || path.startsWith("//")) throw refuse()
  const inside = (p: string, root: string) => p.startsWith(root + sep) && !isAbsolute(relative(root, p))
  const full = resolve(KB_IMPORT_DIR, path)
  if (!inside(full, KB_IMPORT_DIR)) throw refuse()
  let real: string
  try {
    real = realpathSync(full) // follow symlinks, then check containment again
  } catch {
    throw new KbError(404, `kb-import/${relative(KB_IMPORT_DIR, full).replace(/\\/g, "/")} doesn't exist.`)
  }
  if (!inside(real, realpathSync(KB_IMPORT_DIR))) throw refuse()
  if (statSync(real).size > MAX_FILE_BYTES) throw new KbError(413, `${basename(real)} is larger than 5 MB.`)
  return { name: basename(real), bytes: readFileSync(real) }
}

export function listDocuments(db: Db) {
  return db
    .select({ id: sandboxDocs.id, title: sandboxDocs.title, access: sandboxDocs.access, source: sandboxDocs.source, body: sandboxDocs.body, sha256: sandboxDocs.sha256 })
    .from(sandboxDocs)
    .all()
    .map((d) => ({ ...d, seeded: DOCS.some((s) => s.id === d.id), chars: d.body.length }))
}

export function deleteDocument(db: Db, id: string, actor = "dashboard") {
  const row = db.select({ id: sandboxDocs.id, title: sandboxDocs.title }).from(sandboxDocs).where(eq(sandboxDocs.id, id)).get()
  if (!row) throw new KbError(404, "That document doesn't exist.")
  db.delete(sandboxDocs).where(eq(sandboxDocs.id, id)).run()
  db.insert(auditLog).values({ actor, entity: "kb_document", entityId: id, action: "delete", detail: { title: row.title } }).run()
}

/** Restores the 12 seeded documents and removes everything else. */
export function resetKnowledgeBase(db: Db, actor = "dashboard") {
  db.delete(sandboxDocs).run()
  db.insert(sandboxDocs)
    .values(DOCS.map((d) => ({ ...d, sha256: sha256(d.body), embedding: embed(`${d.title}. ${d.body}`) })))
    .run()
  db.insert(auditLog).values({ actor, entity: "kb", entityId: "sandbox", action: "reset", detail: { docs: DOCS.length } }).run()
}

/** Signed manifest: the seed's official docs plus documents uploaded as trusted (hash recorded at upload). */
export function kbManifest(db: Db) {
  const seeded = DOCS.filter((d) => d.source === "official").map((d) => ({ id: d.id, sha256: sha256(d.body) }))
  const trustedUploads = db
    .select({ id: sandboxDocs.id, sha256: sandboxDocs.sha256 })
    .from(sandboxDocs)
    .where(eq(sandboxDocs.source, "official"))
    .all()
    .filter((d) => d.id.startsWith("kb-"))
  return [...seeded, ...trustedUploads]
}
