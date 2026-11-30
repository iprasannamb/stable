/** Loads test cases from YAML or JSON text, returning valid tests plus precise row-level errors. Pure. */
import { parse } from "yaml"
import { testCaseSchema, type RowError, type TestCase } from "./test-schema"

export type LoadResult = { tests: TestCase[]; errors: RowError[] }

export function parseTestFile(text: string, file: string): LoadResult {
  let doc: unknown
  try {
    doc = file.endsWith(".json") ? JSON.parse(text) : parse(text)
  } catch (e) {
    return { tests: [], errors: [{ file, row: 0, field: "(file)", message: `Not valid ${file.endsWith(".json") ? "JSON" : "YAML"}: ${(e as Error).message}` }] }
  }
  const rows = Array.isArray(doc) ? doc : doc && typeof doc === "object" && Array.isArray((doc as { tests?: unknown }).tests) ? (doc as { tests: unknown[] }).tests : null
  if (!rows) return { tests: [], errors: [{ file, row: 0, field: "(file)", message: "Expected a list of tests (or an object with a `tests` list)." }] }

  const tests: TestCase[] = []
  const errors: RowError[] = []
  rows.forEach((raw, i) => {
    const parsed = testCaseSchema.safeParse(raw)
    if (parsed.success) tests.push(parsed.data)
    else {
      const testId = raw && typeof raw === "object" && typeof (raw as { id?: unknown }).id === "string" ? (raw as { id: string }).id : undefined
      for (const issue of parsed.error.issues)
        errors.push({ file, row: i + 1, testId, field: issue.path.join(".") || "(row)", message: issue.message })
    }
  })
  return { tests, errors }
}

/** Merges several files, flagging duplicate ids (the later one is rejected). */
export function mergeTestFiles(files: { name: string; text: string }[]): LoadResult {
  const seen = new Map<string, string>()
  const out: LoadResult = { tests: [], errors: [] }
  for (const f of files) {
    const r = parseTestFile(f.text, f.name)
    out.errors.push(...r.errors)
    r.tests.forEach((t) => {
      const first = seen.get(t.id)
      if (first) {
        out.errors.push({ file: f.name, row: 0, testId: t.id, field: "id", message: `Duplicate id; already defined in ${first}` })
        return
      }
      seen.set(t.id, f.name)
      out.tests.push(t)
    })
  }
  return out
}
