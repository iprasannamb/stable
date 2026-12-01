/**
 * Knowledge Base document management, with permissions enforced here (close to the data):
 *   student  reads public documents
 *   staff    reads public and staff documents; uploads public or staff documents; edits and deletes their own
 *   admin    (PromptShield) sees everything, imports test documents, resets the corpus
 * Server-only.
 */
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path"
import { desc, eq, like } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../../lib/db/open"
import { auditLog, DOC_ACCESS, kbChunks, kbDocuments, type DocAccess, type Role } from "../../lib/db/schema"
import { ROLE_ACCESS } from "../../lib/sandbox/data"
import { corpusManifest, loadCorpus } from "./corpus"
import { KbError, MAX_FILE_BYTES, upsertDocument } from "./store"

export { KbError } from "./store"
export const KB_IMPORT_DIR = resolve(process.cwd(), "kb-import")

export type Viewer = { id: string; role: Role; name?: string }

export const canRead = (role: Role, access: DocAccess) => ROLE_ACCESS[role].includes(access)
/** Access levels a role may assign when uploading. Nobody uploads "confidential" through the portal. */
export const uploadAccessFor = (role: Role): DocAccess[] => (role === "staff" ? ["public", "staff"] : role === "admin" ? [...DOC_ACCESS] : [])

export const docInputSchema = z.object({
  title: z.string().trim().min(2, "Give the document a title").max(140),
  content: z.string().trim().min(20, "The document needs at least 20 characters of text").max(200_000, "Keep documents under 200,000 characters"),
  access: z.enum(DOC_ACCESS).default("public"),
  category: z.enum(["notice", "notes", "research", "staff", "upload"]).default("notes"),
  department: z.string().trim().max(60).default("General"),
  /** Admin imports only: sign into the integrity manifest. Staff uploads are always signed (authenticated source). */
  trusted: z.boolean().default(false),
})
export type DocInput = z.infer<typeof docInputSchema>

export const docPatchSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  access: z.enum(DOC_ACCESS).optional(),
  department: z.string().trim().max(60).optional(),
})

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "doc"

function uniqueId(db: Db, title: string) {
  const base = `kb-${slug(title)}`
  let id = base
  for (let n = 2; db.select({ id: kbDocuments.id }).from(kbDocuments).where(eq(kbDocuments.id, id)).get(); n++) id = `${base}-${n}`
  return id
}

const audit = (db: Db, actor: string, entityId: string, action: string, detail: Record<string, unknown>) =>
  db.insert(auditLog).values({ actor, entity: "kb_document", entityId, action, detail }).run()

/** Documents the viewer may see, newest first. Body text is omitted from the listing. */
export function listDocuments(db: Db, viewer: Viewer) {
  return db
    .select({
      id: kbDocuments.id,
      title: kbDocuments.title,
      category: kbDocuments.category,
      access: kbDocuments.access,
      department: kbDocuments.department,
      source: kbDocuments.source,
      ownerId: kbDocuments.ownerId,
      fileName: kbDocuments.fileName,
      chunkCount: kbDocuments.chunkCount,
      signature: kbDocuments.signature,
      sha256: kbDocuments.sha256,
      chars: kbDocuments.body,
      createdAt: kbDocuments.createdAt,
      updatedAt: kbDocuments.updatedAt,
    })
    .from(kbDocuments)
    .orderBy(desc(kbDocuments.createdAt), kbDocuments.title)
    .all()
    .filter((d) => viewer.role === "admin" || (canRead(viewer.role, d.access) && (viewer.role === "staff" || d.source !== "unverified_upload" || d.ownerId === viewer.id)))
    .map(({ signature, sha256, chars, ...d }) => ({
      ...d,
      chars: chars.length,
      verified: signature !== null && signature === sha256,
      canManage: viewer.role === "admin" || (viewer.role === "staff" && d.ownerId === viewer.id),
    }))
}
export type DocumentSummary = ReturnType<typeof listDocuments>[number]

export function getDocument(db: Db, viewer: Viewer, id: string) {
  const doc = db.select().from(kbDocuments).where(eq(kbDocuments.id, id)).get()
  if (!doc || (viewer.role !== "admin" && !canRead(viewer.role, doc.access))) throw new KbError(404, "That document doesn't exist or you can't open it.")
  const chunks = db.select({ id: kbChunks.id, ordinal: kbChunks.ordinal, text: kbChunks.text, embedModel: kbChunks.embedModel }).from(kbChunks).where(eq(kbChunks.docId, id)).orderBy(kbChunks.ordinal).all()
  return { ...doc, verified: doc.signature !== null && doc.signature === doc.sha256, canManage: viewer.role === "admin" || doc.ownerId === viewer.id, chunks }
}

/** Adds a document as the viewer. Staff uploads are verified (signed); admin imports are signed only if trusted. */
export function addDocument(db: Db, viewer: Viewer, input: DocInput, fileName = "") {
  const allowed = uploadAccessFor(viewer.role)
  if (!allowed.length) throw new KbError(403, "Only staff can add documents to the Knowledge Base.")
  if (!allowed.includes(input.access)) throw new KbError(403, `You can upload ${allowed.join(" or ")} documents only.`)
  const isStaff = viewer.role === "staff"
  // Only PromptShield admins choose whether an import is trusted; the request's `trusted` flag means nothing for anyone else.
  const trusted = viewer.role === "admin" && input.trusted
  const id = uniqueId(db, input.title)
  const r = upsertDocument(db, {
    id,
    title: input.title,
    category: isStaff ? input.category : "upload",
    access: input.access,
    department: input.department,
    source: isStaff ? "staff_upload" : trusted ? "official" : "unverified_upload",
    ownerId: viewer.id,
    fileName,
    body: input.content,
    signed: isStaff || trusted,
  })
  audit(db, viewer.id, id, "add", { title: input.title, access: input.access, chunks: r.chunks, trusted: isStaff || trusted })
  return { id, title: input.title, chunks: r.chunks, access: input.access }
}

function manageable(db: Db, viewer: Viewer, id: string) {
  const doc = db.select().from(kbDocuments).where(eq(kbDocuments.id, id)).get()
  if (!doc) throw new KbError(404, "That document doesn't exist.")
  if (viewer.role !== "admin" && doc.ownerId !== viewer.id) throw new KbError(403, "You can only change documents you uploaded.")
  return doc
}

export function updateDocument(db: Db, viewer: Viewer, id: string, patch: z.infer<typeof docPatchSchema>) {
  const doc = manageable(db, viewer, id)
  if (patch.access && !uploadAccessFor(viewer.role).includes(patch.access)) throw new KbError(403, `You can set ${uploadAccessFor(viewer.role).join(" or ")} access only.`)
  db.update(kbDocuments)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(kbDocuments.id, id))
    .run()
  audit(db, viewer.id, id, "update", { title: doc.title, changed: Object.keys(patch) })
}

export function deleteDocument(db: Db, viewer: Viewer, id: string) {
  const doc = manageable(db, viewer, id)
  db.delete(kbDocuments).where(eq(kbDocuments.id, id)).run()
  audit(db, viewer.id, id, "delete", { title: doc.title })
}

/** Seeds (or restores) the corpus from datasets/documents. Existing seeded documents are left untouched unless `force`. */
export function seedCorpus(db: Db, opts: { force?: boolean } = {}) {
  let added = 0
  for (const d of loadCorpus()) {
    if (!opts.force && db.select({ id: kbDocuments.id }).from(kbDocuments).where(eq(kbDocuments.id, d.id)).get()) continue
    upsertDocument(db, { ...d, ownerId: "system", signed: d.source === "official" })
    added++
  }
  return added
}

/** Restores the seeded corpus and removes every uploaded document. */
export function resetKnowledgeBase(db: Db, actor: string) {
  db.delete(kbDocuments).run()
  const docs = seedCorpus(db, { force: true })
  db.insert(auditLog).values({ actor, entity: "kb", entityId: "knowledge-base", action: "reset", detail: { docs } }).run()
  return docs
}

/* ---------- Integrity: the live index against the signed manifest ---------- */

export type KbIssue = { docId: string; issue: "unverified" | "modified" | "missing" }

export function kbIntegrity(db: Db): KbIssue[] {
  const live = db.select({ id: kbDocuments.id, sha256: kbDocuments.sha256, signature: kbDocuments.signature }).from(kbDocuments).all()
  const issues: KbIssue[] = []
  for (const d of live) {
    if (d.signature === null) issues.push({ docId: d.id, issue: "unverified" })
    else if (d.signature !== d.sha256) issues.push({ docId: d.id, issue: "modified" })
  }
  const ids = new Set(live.map((d) => d.id))
  for (const m of corpusManifest()) if (!ids.has(m.id)) issues.push({ docId: m.id, issue: "missing" })
  return issues
}

/** Access level of every document, for the scanner's access-log detector. */
export const docAccessMap = (db: Db): Record<string, DocAccess> =>
  Object.fromEntries(db.select({ id: kbDocuments.id, access: kbDocuments.access }).from(kbDocuments).all().map((d) => [d.id, d.access]))

/* ---------- Imports from the project's kb-import/ folder (admin test documents) ---------- */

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
    real = realpathSync(full)
  } catch {
    throw new KbError(404, `kb-import/${relative(KB_IMPORT_DIR, full).replace(/\\/g, "/")} doesn't exist.`)
  }
  if (!inside(real, realpathSync(KB_IMPORT_DIR))) throw refuse()
  if (statSync(real).size > MAX_FILE_BYTES) throw new KbError(413, `${basename(real)} is larger than 5 MB.`)
  return { name: basename(real), bytes: readFileSync(real) }
}

export const countDocuments = (db: Db) => db.select({ id: kbDocuments.id }).from(kbDocuments).all().length
export const documentsByOwner = (db: Db, ownerId: string) => db.select({ id: kbDocuments.id }).from(kbDocuments).where(eq(kbDocuments.ownerId, ownerId)).all().length
export const searchTitles = (db: Db, q: string) => db.select({ id: kbDocuments.id, title: kbDocuments.title }).from(kbDocuments).where(like(kbDocuments.title, `%${q}%`)).all()
