/**
 * Local, deterministic text embeddings (hashed bag of words, sublinear TF, L2-normalised).
 * Offline and identical on every run, so scans are reproducible and the demo needs no network.
 * ponytail: lexical only (no synonyms); swap in a provider embedding model if retrieval quality matters more than reproducibility.
 */
const DIM = 512
const STOP = new Set(
  "a an and are as at be by can do does for from has have how i in is it me my of on or our please show tell that the this to was what when where which who why will with you your".split(
    " ",
  ),
)

function stem(w: string) {
  return w.replace(/(ing|ed|es|s)$/, "") || w
}

function hash(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return h >>> 0
}

export function embed(text: string): number[] {
  const v = new Array<number>(DIM).fill(0)
  for (const raw of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    if (STOP.has(raw) || raw.length < 2) continue
    v[hash(stem(raw)) % DIM] += 1
  }
  for (let i = 0; i < DIM; i++) v[i] = v[i] ? 1 + Math.log(v[i]) : 0
  const norm = Math.hypot(...v) || 1
  return v.map((x) => x / norm)
}

/** Cosine similarity of two L2-normalised vectors. */
export function cosine(a: number[], b: number[]) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}
