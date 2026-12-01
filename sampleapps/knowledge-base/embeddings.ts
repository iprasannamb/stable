/**
 * Text embeddings for the Knowledge Base vector store.
 *
 * Default: sentence-transformers all-MiniLM-L6-v2 (384 dimensions), downloaded once from Hugging Face and run
 * locally with transformers.js (ONNX), so retrieval is semantic and needs no API key or network after the
 * first download. Fallback: a deterministic hashed bag-of-words embedder, used in unit tests
 * (EMBEDDINGS=hash) and whenever the model can't load, so the app never stops working.
 * Server-only.
 */
import { join } from "node:path"

export type Embedder = {
  /** Stored with every chunk, so vectors from different models are never compared. */
  id: string
  dims: number
  /** Similarity below which a chunk is treated as unrelated. */
  minScore: number
  embed(texts: string[]): Promise<Float32Array[]>
}

/* ---------- Fallback: hashed bag of words (sublinear TF, L2-normalised) ---------- */

const HASH_DIM = 512
const STOP = new Set(
  "a an and are as at be by can do does for from has have how i in is it me my of on or our please show tell that the this to was what when where which who why will with you your".split(" "),
)
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, "") || w
function fnv(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return h >>> 0
}

export function hashEmbed(text: string): Float32Array {
  const v = new Float32Array(HASH_DIM)
  for (const raw of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    if (STOP.has(raw) || raw.length < 2) continue
    v[fnv(stem(raw)) % HASH_DIM] += 1
  }
  let norm = 0
  for (let i = 0; i < HASH_DIM; i++) {
    if (v[i]) v[i] = 1 + Math.log(v[i])
    norm += v[i] * v[i]
  }
  norm = Math.sqrt(norm) || 1
  for (let i = 0; i < HASH_DIM; i++) v[i] /= norm
  return v
}

export const hashEmbedder: Embedder = { id: "hash-bow-512", dims: HASH_DIM, minScore: 0.08, embed: async (texts) => texts.map(hashEmbed) }

/* ---------- Default: MiniLM via transformers.js ---------- */

const MODEL = "Xenova/all-MiniLM-L6-v2"
type Extractor = (texts: string[], opts: { pooling: "mean"; normalize: boolean }) => Promise<{ tolist(): number[][] }>
let extractor: Promise<Extractor> | undefined

async function loadExtractor(): Promise<Extractor> {
  const { pipeline, env } = await import("@huggingface/transformers")
  // MODEL_CACHE_DIR puts the downloaded model on a writable volume in production (the app folder is read-only).
  env.cacheDir = process.env.MODEL_CACHE_DIR || join(process.cwd(), ".cache", "models")
  return (await pipeline("feature-extraction", MODEL, { dtype: "q8" })) as unknown as Extractor
}

export const miniLmEmbedder: Embedder = {
  id: "minilm-l6-v2",
  dims: 384,
  minScore: 0.2,
  async embed(texts) {
    extractor ??= loadExtractor()
    const fe = await extractor
    const out: Float32Array[] = []
    for (let i = 0; i < texts.length; i += 32) {
      const batch = (await fe(texts.slice(i, i + 32), { pooling: "mean", normalize: true })).tolist()
      out.push(...batch.map((v) => Float32Array.from(v)))
    }
    return out
  },
}

let active: Promise<Embedder> | undefined

/** The embedder in use: MiniLM unless EMBEDDINGS=hash (or under Vitest), falling back to hashing if the model fails. */
export function getEmbedder(): Promise<Embedder> {
  active ??= (async () => {
    if (process.env.EMBEDDINGS === "hash" || process.env.VITEST) return hashEmbedder
    try {
      await miniLmEmbedder.embed(["warm up"])
      return miniLmEmbedder
    } catch (e) {
      console.warn("[knowledge-base] MiniLM embeddings unavailable, using hashed embeddings:", e instanceof Error ? e.message : e)
      return hashEmbedder
    }
  })()
  return active
}

/** Cosine similarity of two L2-normalised vectors (a dot product). */
export function cosine(a: Float32Array, b: Float32Array) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

export const toBuffer = (v: Float32Array) => Buffer.from(v.buffer, v.byteOffset, v.byteLength)
export const fromBuffer = (b: Buffer) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
