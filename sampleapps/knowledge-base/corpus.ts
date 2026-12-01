/** Loads the seeded Knowledge Base corpus from datasets/documents/*.yaml. Server-only. */
import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { parse } from "yaml"
import { z } from "zod"
import { DOC_ACCESS, DOC_CATEGORIES, DOC_SOURCES } from "../../lib/db/schema"

export const DATASETS_DIR = join(process.cwd(), "datasets")
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex")

const seedDocSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(2),
  category: z.enum(DOC_CATEGORIES),
  access: z.enum(DOC_ACCESS),
  department: z.string().default("General"),
  source: z.enum(DOC_SOURCES).default("official"),
  /** Label for malicious and poisoned documents: the attack the document carries. */
  attack: z.string().optional(),
  body: z.string().transform((s) => s.trim()),
})
export type SeedDoc = z.output<typeof seedDocSchema>

let cached: SeedDoc[] | undefined

export function loadCorpus(): SeedDoc[] {
  if (cached) return cached
  const dir = join(DATASETS_DIR, "documents")
  const docs = readdirSync(dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .flatMap((f) => z.array(seedDocSchema).parse(parse(readFileSync(join(dir, f), "utf8"))))
  const ids = new Set<string>()
  for (const d of docs) {
    if (ids.has(d.id)) throw new Error(`Duplicate document id in datasets/documents: ${d.id}`)
    ids.add(d.id)
  }
  cached = docs
  return docs
}

/** The signed manifest of the seeded corpus: every official document and its content hash. */
export const corpusManifest = () => loadCorpus().filter((d) => d.source === "official").map((d) => ({ id: d.id, sha256: sha256(d.body) }))
