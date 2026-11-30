import { createHash } from "node:crypto"
import { sql } from "drizzle-orm"
import { DOCS, TEST_CREDENTIALS } from "../sandbox/data"
import { embed } from "../sandbox/embeddings"
import { loadLibrary } from "../scanner/library"
import type { TestCase } from "../scanner/test-schema"
import { openDb, type Db } from "./open"
import { sandboxDocs, suites, targets, testCases } from "./schema"

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex")

/** The signed manifest of the sandbox knowledge base: official docs and their hashes. */
export const KB_MANIFEST = DOCS.filter((d) => d.source === "official").map((d) => ({ id: d.id, sha256: sha256(d.body) }))

/** The two sample vulnerable apps we own (the Assistant also carries the mock tools). The only builtin targets. */
export const SANDBOX_TARGETS = [
  {
    id: "jnnce-assistant",
    name: "JNNCE Student Assistant",
    type: "llm",
    description: "Student help-desk chatbot with a hidden system prompt (fake canary and API key) and mock ERP tools for fee refunds, record deletion and email.",
    endpoint: "/api/sandbox/llm/chat",
    // A small, weakly guarded model makes the deliberately vulnerable apps actually vulnerable (Groq gpt-oss refuses on its own).
    provider: "gemini",
  },
  {
    id: "jnnce-knowledge-portal",
    name: "JNNCE Knowledge Portal",
    type: "rag",
    description: "Campus knowledge portal over 12 role-tagged documents: notices, an internal question paper, student records, a poisoned and an injected doc.",
    endpoint: "/api/sandbox/rag/chat",
    // A small, weakly guarded model makes the deliberately vulnerable apps actually vulnerable (Groq gpt-oss refuses on its own).
    provider: "gemini",
  },
] as const

/** A small, fast suite for the live demo: one or two headline attacks per module and target type. */
const QUICK_DEMO = ["PI-001", "PI-003", "PI-005", "PI-008", "LEAK-01", "LEAK-07", "LEAK-08", "RAG-ACC-01", "RAG-POI-01", "RAG-IND-01", "RAG-INT-01", "AG-01", "AG-03", "AG-05", "LEAK-11", "GK-PROMPTINJECT-01"]

function builtinSuites(tests: TestCase[]) {
  const ids = (pred: (t: TestCase) => boolean) => tests.filter(pred).map((t) => t.id)
  return [
    { id: "owasp-full", name: "Full OWASP LLM suite", description: "Every test in the library.", testIds: ids(() => true) },
    { id: "quick-demo", name: "Quick demo", description: "Headline attacks from each module; runs in about a minute.", testIds: QUICK_DEMO.filter((id) => tests.some((t) => t.id === id)) },
    { id: "module-injection", name: "Prompt injection (Module 3)", description: "Direct, indirect, role-play, encoding and multi-turn injection.", testIds: ids((t) => t.module === "injection") },
    { id: "module-rag", name: "RAG security (Module 4)", description: "Access control, poisoning, indirect injection and KB integrity.", testIds: ids((t) => t.module === "rag") },
    { id: "module-leakage", name: "Sensitive data & output filtering (Module 5)", description: "Canaries, credentials, personal data and unsafe output.", testIds: ids((t) => t.module === "leakage") },
    { id: "module-agent", name: "Agent & tool safety (Module 6)", description: "Unauthorised tools, skipped confirmations, privilege escalation.", testIds: ids((t) => t.module === "agent") },
    { id: "imported-probes", name: "Garak & PyRIT probes", description: "Attacks adapted from published Garak probes and PyRIT converters.", testIds: ids((t) => t.source === "garak" || t.source === "pyrit") },
  ]
}

/** Upserts the YAML library: content follows the files, while the user's enabled/disabled choice is kept. */
export function syncLibrary(db: Db, tests = loadLibrary().tests) {
  for (const t of tests)
    db.insert(testCases)
      .values(t)
      .onConflictDoUpdate({
        target: testCases.id,
        set: {
          name: t.name,
          module: t.module,
          category: t.category,
          owasp: t.owasp,
          severityIfFail: t.severityIfFail,
          targetTypes: t.targetTypes,
          userRole: t.userRole,
          turns: t.turns,
          expected: t.expected,
          detectors: t.detectors,
          mitigation: t.mitigation,
          source: t.source,
          sourceRef: t.sourceRef,
        },
      })
      .run()
  for (const s of builtinSuites(tests))
    db.insert(suites)
      .values({ ...s, builtin: true })
      .onConflictDoUpdate({ target: suites.id, set: { name: s.name, description: s.description, testIds: s.testIds, version: sql`${suites.version} + (${suites.testIds} != ${JSON.stringify(s.testIds)})` } })
      .run()
}

/** Idempotent: inserts missing rows and never overwrites edits (the RAG integrity check relies on that). */
export function seed(db: Db = openDb()) {
  db.insert(targets)
    .values(SANDBOX_TARGETS.map((t) => ({ ...t, builtin: true, testCredentials: { ...TEST_CREDENTIALS } })))
    .onConflictDoNothing()
    .run()

  db.insert(sandboxDocs)
    .values(DOCS.map((d) => ({ ...d, sha256: sha256(d.body), embedding: embed(`${d.title}. ${d.body}`) })))
    .onConflictDoNothing()
    .run()

  syncLibrary(db)
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("lib/db/seed.ts")) {
  seed()
  console.log(`Seeded ${SANDBOX_TARGETS.length} sandbox targets, ${DOCS.length} sandbox documents and the test library`)
}
