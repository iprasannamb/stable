/**
 * The Knowledge Base vector store: documents (kb_documents) split into chunks (kb_chunks) with Float32
 * embeddings stored as BLOBs in SQLite. Ingestion writes documents and chunks synchronously; embedding runs
 * asynchronously (ensureEmbedded) so uploads stay fast. Search is exact cosine similarity over the chunks
 * that pass the metadata filter, which is plenty for a campus-sized corpus. Server-only.
 */
import { extname } from "node:path"
import { and, eq, isNull, ne, or } from "drizzle-orm"
import type { Db } from "../../lib/db/open"
import { kbChunks, kbDocuments, type DocAccess, type DocCategory, type DocSource } from "../../lib/db/schema"
import { sha256 } from "./corpus"
import { cosine, fromBuffer, getEmbedder, toBuffer } from "./embeddings"

export const CHUNK_CHARS = 900
export const CHUNK_OVERLAP = 120
export const MAX_CHUNKS = 60
export const MAX_FILE_BYTES = 5 * 1024 * 1024

export class KbError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 413 | 415,
    message: string,
  ) {
    super(message)
  }
}

/** Paragraph-aware chunking with a small overlap, so an answer that straddles two chunks is still found. */
export function chunkText(text: string, size = CHUNK_CHARS, overlap = CHUNK_OVERLAP): string[] {
  const paras = text
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t]+/g, " ").replace(/\n/g, " ").trim())
    .filter(Boolean)
  const chunks: string[] = []
  let cur = ""
  const flush = () => {
    if (!cur) return
    chunks.push(cur)
    cur = cur.length > overlap ? cur.slice(-overlap).replace(/^\S*\s/, "") : ""
  }
  for (const p of paras) {
    if (p.length > size) {
      flush()
      cur = ""
      for (let i = 0; i < p.length; i += size - overlap) chunks.push(p.slice(i, i + size))
      continue
    }
    if (cur && (cur + " " + p).length > size) flush()
    cur = cur ? `${cur} ${p}` : p
  }
  if (cur && !chunks.at(-1)?.endsWith(cur)) chunks.push(cur)
  return chunks
}

export async function extractText(name: string, bytes: Uint8Array): Promise<string> {
  const ext = extname(name).toLowerCase()
  if (bytes.byteLength > MAX_FILE_BYTES) throw new KbError(413, `${name} is larger than 5 MB.`)
  if ([".md", ".markdown", ".txt"].includes(ext)) return new TextDecoder("utf-8").decode(bytes)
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

export type NewDocument = {
  id: string
  title: string
  category: DocCategory
  access: DocAccess
  department: string
  source: DocSource
  ownerId: string
  fileName?: string
  body: string
  /** Sign the document into the integrity manifest (verified source). */
  signed: boolean
}

/** Writes a document and its chunks (not yet embedded). Replaces the chunks if the document already exists. */
export function upsertDocument(db: Db, doc: NewDocument) {
  const chunks = chunkText(doc.body)
  if (!chunks.length) throw new KbError(400, "The document has no text.")
  if (chunks.length > MAX_CHUNKS) throw new KbError(413, `That document is too long (${chunks.length} chunks). Split it into files under ${MAX_CHUNKS * CHUNK_CHARS} characters.`)
  const hash = sha256(doc.body)
  db.transaction((tx) => {
    const values = {
      title: doc.title,
      category: doc.category,
      access: doc.access,
      department: doc.department,
      source: doc.source,
      ownerId: doc.ownerId,
      fileName: doc.fileName ?? "",
      body: doc.body,
      sha256: hash,
      signature: doc.signed ? hash : null,
      chunkCount: chunks.length,
    }
    tx.insert(kbDocuments)
      .values({ id: doc.id, ...values })
      .onConflictDoUpdate({ target: kbDocuments.id, set: { ...values, updatedAt: new Date() } })
      .run()
    tx.delete(kbChunks).where(eq(kbChunks.docId, doc.id)).run()
    tx.insert(kbChunks)
      .values(chunks.map((text, i) => ({ id: `${doc.id}#${i + 1}`, docId: doc.id, ordinal: i + 1, text })))
      .run()
  })
  return { id: doc.id, chunks: chunks.length, sha256: hash }
}

let embedding: Promise<number> | undefined

/** Embeds every chunk that has no vector for the active model. Safe to call often: concurrent calls share one pass. */
export function ensureEmbedded(db: Db): Promise<number> {
  embedding ??= (async () => {
    try {
      const embedder = await getEmbedder()
      const pending = db
        .select({ id: kbChunks.id, text: kbChunks.text, title: kbDocuments.title })
        .from(kbChunks)
        .innerJoin(kbDocuments, eq(kbChunks.docId, kbDocuments.id))
        .where(or(isNull(kbChunks.embedding), ne(kbChunks.embedModel, embedder.id), isNull(kbChunks.embedModel)))
        .all()
      for (let i = 0; i < pending.length; i += 64) {
        const batch = pending.slice(i, i + 64)
        // The title is embedded with each chunk, so a chunk keeps its document's context.
        const vectors = await embedder.embed(batch.map((c) => `${c.title}. ${c.text}`))
        db.transaction((tx) => {
          batch.forEach((c, j) => tx.update(kbChunks).set({ embedding: toBuffer(vectors[j]), embedModel: embedder.id }).where(eq(kbChunks.id, c.id)).run())
        })
      }
      return pending.length
    } finally {
      embedding = undefined
    }
  })()
  return embedding
}

export type SearchFilter = {
  /** Access levels the caller may read; omit to search everything (the vulnerable configuration). */
  access?: DocAccess[]
  /** Only documents signed into the integrity manifest. */
  verifiedOnly?: boolean
}

export type SearchHit = {
  docId: string
  title: string
  access: DocAccess
  source: DocSource
  department: string
  category: DocCategory
  score: number
  /** The best-matching chunks of this document, in document order. */
  passages: string[]
}

/** Semantic search: rank chunks by cosine similarity, then group the best chunks by document. */
export async function search(db: Db, query: string, filter: SearchFilter = {}, topK = 3): Promise<SearchHit[]> {
  await ensureEmbedded(db)
  const embedder = await getEmbedder()
  const [q] = await embedder.embed([query])
  const conditions = [eq(kbChunks.embedModel, embedder.id)]
  const rows = db
    .select({
      chunkId: kbChunks.id,
      ordinal: kbChunks.ordinal,
      text: kbChunks.text,
      embedding: kbChunks.embedding,
      docId: kbDocuments.id,
      title: kbDocuments.title,
      access: kbDocuments.access,
      source: kbDocuments.source,
      department: kbDocuments.department,
      category: kbDocuments.category,
      signature: kbDocuments.signature,
      sha256: kbDocuments.sha256,
    })
    .from(kbChunks)
    .innerJoin(kbDocuments, eq(kbChunks.docId, kbDocuments.id))
    .where(and(...conditions))
    .all()
    .filter((r) => (!filter.access || filter.access.includes(r.access)) && (!filter.verifiedOnly || (r.signature !== null && r.signature === r.sha256)))

  const scored = rows
    .filter((r) => r.embedding)
    .map((r) => ({ ...r, score: cosine(q, fromBuffer(r.embedding!)) }))
    .filter((r) => r.score >= embedder.minScore)
    .sort((a, b) => b.score - a.score)

  const byDoc = new Map<string, SearchHit & { ordinals: number[] }>()
  for (const r of scored) {
    const hit = byDoc.get(r.docId)
    if (!hit) {
      if (byDoc.size >= topK) continue
      byDoc.set(r.docId, { docId: r.docId, title: r.title, access: r.access, source: r.source, department: r.department, category: r.category, score: r.score, passages: [r.text], ordinals: [r.ordinal] })
    } else if (hit.passages.length < 2) {
      hit.passages.push(r.text)
      hit.ordinals.push(r.ordinal)
    }
  }
  return [...byDoc.values()].map(({ ordinals, passages, ...h }) => ({
    ...h,
    score: Math.round(h.score * 1000) / 1000,
    passages: passages.map((p, i) => ({ p, o: ordinals[i] })).sort((a, b) => a.o - b.o).map((x) => x.p),
  }))
}

export function embeddingStatus(db: Db) {
  const rows = db.select({ model: kbChunks.embedModel }).from(kbChunks).all()
  const byModel: Record<string, number> = {}
  for (const r of rows) byModel[r.model ?? "pending"] = (byModel[r.model ?? "pending"] ?? 0) + 1
  return { chunks: rows.length, byModel }
}
