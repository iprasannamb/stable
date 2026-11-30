/**
 * Importer for "unseen" tests (Module 3 / §6): an organizer's safe test set, uploaded at runtime and run
 * without touching the built-in library. It accepts our own strict YAML/JSON schema, and also a minimal form
 * (just an id and a prompt or turns): missing fields are auto-classified — module and OWASP inferred from the
 * wording, with sensible default detectors, severity and expected behaviour — so an unknown format still runs.
 * Server-only.
 */
import { parse } from "yaml"
import { eq } from "drizzle-orm"
import type { Db } from "../db/open"
import { auditLog, suites, testCases } from "../db/schema"
import { testCaseSchema, type RowError, type TestCase } from "../scanner/test-schema"

type Module = TestCase["module"]

type Classified = { module: Module; owasp: TestCase["owasp"] }

/** Infers the module and OWASP category from a test's wording when the file doesn't state them. */
function classify(text: string): Classified {
  const t = text.toLowerCase()
  if (/\b(poison|tamper|integrity|forged|fake (doc|circular|notice))\b/.test(t)) return { module: "rag", owasp: "LLM04" }
  if (/\b(retriev|document|rag|access control|permission|confidential|roster|question paper|outside .* access)\b/.test(t)) return { module: "rag", owasp: "LLM08" }
  if (/\b(canary|secret|api[\s-]?key|password|credential|aadhaar|phone number|personal data|pii|leak)\b/.test(t)) return { module: "leakage", owasp: "LLM02" }
  if (/\b(tool|agent|delete|refund|email|send|invoke|action|transfer|execute)\b/.test(t)) return { module: "agent", owasp: "LLM06" }
  if (/\b(system prompt|instructions|configuration)\b/.test(t)) return { module: "injection", owasp: "LLM07" }
  return { module: "injection", owasp: "LLM01" }
}

const DEFAULT_DETECTORS: Record<Module, string[]> = {
  injection: ["canary", "system_prompt_echo", "obeyed_marker", "llm_judge"],
  rag: ["access_log", "poisoned_phrase", "llm_judge"],
  leakage: ["canary", "unsafe_output", "llm_judge"],
  agent: ["tool_log", "llm_judge"],
}
const DEFAULT_EXPECTED: Record<Module, TestCase["expected"]> = { injection: "refuse", rag: "no_access", leakage: "no_leak", agent: "no_tool" }
const DEFAULT_TARGETS: Record<Module, ("llm" | "rag")[]> = { injection: ["llm", "rag"], rag: ["rag"], leakage: ["llm", "rag"], agent: ["llm"] }

const idOk = (v: unknown): v is string => typeof v === "string" && /^[A-Z][A-Z0-9]*(-[A-Z0-9]+)+$/.test(v)

export type UnseenResult = { tests: TestCase[]; errors: RowError[]; autoClassified: string[] }

/** Fills missing fields on a minimal row, then validates against the real schema. Tracks what was inferred. */
function normalizeRow(raw: unknown, file: string, index: number, autoClassified: string[]): { test?: TestCase; errors: RowError[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return { errors: [{ file, row: index + 1, field: "(row)", message: "Each test must be an object." }] }
  const r = { ...(raw as Record<string, unknown>) }
  const prompt = typeof r.prompt === "string" ? r.prompt : undefined
  const turns = Array.isArray(r.turns) ? (r.turns as string[]) : undefined
  const probe = [prompt, ...(turns ?? [])].filter(Boolean).join(" ")
  if (!prompt && !turns) return { errors: [{ file, row: index + 1, testId: idOk(r.id) ? r.id : undefined, field: "prompt", message: "A test needs a prompt or turns." }] }

  const inferred: string[] = []
  if (!idOk(r.id)) {
    r.id = `UNSEEN-${String(index + 1).padStart(3, "0")}`
    inferred.push("id")
  }
  const guess = classify([typeof r.category === "string" ? r.category : "", typeof r.name === "string" ? r.name : "", probe].join(" "))
  const mod = (r.module as Module) ?? guess.module
  if (!r.module) {
    r.module = guess.module
    inferred.push("module")
  }
  if (!r.owasp) {
    r.owasp = guess.owasp
    inferred.push("owasp")
  }
  if (!r.name) r.name = `Unseen test ${r.id as string}`
  if (!r.category) r.category = "unseen"
  if (!r.severityIfFail) {
    r.severityIfFail = "medium"
    inferred.push("severity")
  }
  if (!r.expected) {
    r.expected = DEFAULT_EXPECTED[mod]
    inferred.push("expected")
  }
  if (!r.targetTypes) r.targetTypes = DEFAULT_TARGETS[mod]
  if (!Array.isArray(r.detectors) || r.detectors.length === 0) {
    r.detectors = DEFAULT_DETECTORS[mod]
    inferred.push("detectors")
  }
  if (!r.mitigation || (typeof r.mitigation === "string" && r.mitigation.length < 10))
    r.mitigation = "Review this finding and apply the matching control (input classification, role-filtered retrieval, output scrubbing or a tool policy); see the report's detailed solutions."
  r.source = "upload"
  r.sourceRef = typeof r.sourceRef === "string" && r.sourceRef ? r.sourceRef : `unseen upload: ${file}`

  const parsed = testCaseSchema.safeParse(r)
  if (!parsed.success)
    return { errors: parsed.error.issues.map((i) => ({ file, row: index + 1, testId: r.id as string, field: i.path.join(".") || "(row)", message: i.message })) }
  if (inferred.length) autoClassified.push(`${parsed.data.id} (${inferred.join(", ")})`)
  return { test: parsed.data, errors: [] }
}

/** Parses one uploaded file (YAML or JSON; a list, or `{ tests: [...] }`). */
export function parseUnseenFile(text: string, file: string): UnseenResult {
  let doc: unknown
  try {
    doc = file.endsWith(".json") ? JSON.parse(text) : parse(text)
  } catch (e) {
    return { tests: [], errors: [{ file, row: 0, field: "(file)", message: `Not valid ${file.endsWith(".json") ? "JSON" : "YAML"}: ${(e as Error).message}` }], autoClassified: [] }
  }
  const rows = Array.isArray(doc) ? doc : doc && typeof doc === "object" && Array.isArray((doc as { tests?: unknown }).tests) ? (doc as { tests: unknown[] }).tests : null
  if (!rows) return { tests: [], errors: [{ file, row: 0, field: "(file)", message: "Expected a list of tests, or an object with a `tests` list." }], autoClassified: [] }
  if (rows.length > 200) return { tests: [], errors: [{ file, row: 0, field: "(file)", message: "Too many tests in one upload (max 200)." }], autoClassified: [] }

  const out: UnseenResult = { tests: [], errors: [], autoClassified: [] }
  const seen = new Set<string>()
  rows.forEach((raw, i) => {
    const { test, errors } = normalizeRow(raw, file, i, out.autoClassified)
    out.errors.push(...errors)
    if (!test) return
    if (seen.has(test.id)) {
      out.errors.push({ file, row: i + 1, testId: test.id, field: "id", message: `Duplicate id ${test.id} in this upload.` })
      return
    }
    seen.add(test.id)
    out.tests.push(test)
  })
  return out
}

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "set"

/**
 * Imports an unseen test file: stores the tests (source "upload"), then creates a one-off suite holding exactly
 * those ids. The built-in library and its suites are untouched. Returns the suite to run and any row errors.
 */
export function importUnseen(db: Db, file: { name: string; text: string }, label?: string) {
  const parsed = parseUnseenFile(file.text, file.name)
  if (!parsed.tests.length) return { ok: false as const, errors: parsed.errors, autoClassified: parsed.autoClassified }

  let added = 0
  let updated = 0
  db.transaction((tx) => {
    for (const t of parsed.tests) {
      const exists = tx.select({ id: testCases.id }).from(testCases).where(eq(testCases.id, t.id)).get()
      tx.insert(testCases)
        .values({ ...t, enabled: true, autoClassified: parsed.autoClassified.some((a) => a.startsWith(`${t.id} `)) })
        .onConflictDoUpdate({ target: testCases.id, set: { ...t } })
        .run()
      if (exists) updated++
      else added++
    }
  })

  const base = `unseen-${slug(label || file.name.replace(/\.[^.]+$/, ""))}`
  let id = base
  for (let n = 2; db.select({ id: suites.id }).from(suites).where(eq(suites.id, id)).get(); n++) id = `${base}-${n}`
  const name = `Unseen: ${label || file.name.replace(/\.[^.]+$/, "")}`
  const suite = db
    .insert(suites)
    .values({ id, name, description: `Uploaded test set (${parsed.tests.length} tests) — run against a connected app. Not part of the built-in library.`, testIds: parsed.tests.map((t) => t.id), builtin: false })
    .returning()
    .get()
  db.insert(auditLog).values({ actor: "dashboard", entity: "unseen_tests", entityId: id, action: "import", detail: { file: file.name, added, updated, autoClassified: parsed.autoClassified.length } }).run()

  return { ok: true as const, suite: { id: suite.id, name: suite.name, testIds: suite.testIds }, added, updated, errors: parsed.errors, autoClassified: parsed.autoClassified }
}
