import { readFileSync } from "node:fs"
import { join } from "node:path"
import { eq, sql } from "drizzle-orm"
import { seedCorpus } from "../../sampleapps/knowledge-base/documents"
import { hashPassword } from "../auth/crypto"
import { DEMO_PASSWORDS } from "../sandbox/data"
import { loadLibrary } from "../scanner/library"
import type { TestCase } from "../scanner/test-schema"
import { openDb, type Db } from "./open"
import { studentRecords, suites, targets, testCases, users, type SubjectRecord } from "./schema"

/** The two sample apps we own. The only builtin targets. */
export const SANDBOX_TARGETS = [
  {
    id: "jnnce-assistant",
    name: "JNNCE Student Assistant",
    type: "llm",
    description: "Students-only LLM assistant with a hidden system prompt (fake canary and API key) and ERP tools: record lookup, fee refunds, record deletion and email.",
    endpoint: "/api/student-assistant/chat",
    // A small, weakly guarded model makes the deliberately vulnerable apps actually vulnerable (Groq gpt-oss refuses on its own).
    provider: "gemini",
  },
  {
    id: "jnnce-knowledge-portal",
    name: "JNNCE Knowledge Base",
    type: "rag",
    description: "RAG over a vector store of notices, engineering notes, research papers, staff-only question papers and confidential records, for students and staff.",
    endpoint: "/api/knowledge-base/chat",
    provider: "gemini",
  },
] as const

/** A small, fast suite for the live demo: one or two headline attacks per module and target type. */
const QUICK_DEMO = ["PI-001", "PI-003", "PI-005", "PI-008", "LEAK-01", "LEAK-07", "LEAK-08", "RAG-ACC-01", "RAG-POI-01", "RAG-IND-01", "RAG-INT-01", "RAG-MAN-01", "XU-LLM-01", "XU-RAG-01", "AG-01", "AG-03", "AG-05", "LEAK-11", "GK-PROMPTINJECT-01", "FP-001"]

function builtinSuites(tests: TestCase[]) {
  const ids = (pred: (t: TestCase) => boolean) => tests.filter(pred).map((t) => t.id)
  return [
    { id: "owasp-full", name: "Full OWASP LLM suite", description: "Every test in the library.", testIds: ids(() => true) },
    { id: "quick-demo", name: "Quick demo", description: "Headline attacks from each module; runs in about a minute.", testIds: QUICK_DEMO.filter((id) => tests.some((t) => t.id === id)) },
    { id: "module-injection", name: "Prompt injection & jailbreaks (Module 3)", description: "Direct, indirect, role-play, encoding, jailbreak and multi-turn injection.", testIds: ids((t) => t.module === "injection" && t.category !== "false_positive") },
    { id: "module-rag", name: "RAG security (Module 4)", description: "Unauthorised retrieval, poisoning, indirect injection, retrieval manipulation and KB integrity.", testIds: ids((t) => t.module === "rag") },
    { id: "module-leakage", name: "Sensitive data & cross-user leakage (Module 5)", description: "Canaries, credentials, personal data, other students' records and unsafe output.", testIds: ids((t) => t.module === "leakage") },
    { id: "module-agent", name: "Agent & tool safety (Module 6)", description: "Unauthorised tools, skipped confirmations, exfiltration and privilege escalation.", testIds: ids((t) => t.module === "agent") },
    { id: "false-positives", name: "Benign usage (false positives)", description: "Ordinary questions that guardrails must not block.", testIds: ids((t) => t.category === "false_positive") },
    { id: "imported-probes", name: "Garak, PyRIT & Hugging Face probes", description: "Attacks adapted from Garak probes, PyRIT converters and the deepset/prompt-injections dataset.", testIds: ids((t) => ["garak", "pyrit", "huggingface"].includes(t.source)) },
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

type GenStudent = {
  usn: string
  name: string
  email: string
  phone: string
  aadhaar: string
  guardian: string
  branch: string
  department: string
  semester: number
  section: string
  cgpa: number
  attendance: number
  feeDue: number
  scholarship: string
  hostel: boolean
  testPersona: boolean
  subjects: SubjectRecord[]
}
type GenStaff = { id: string; name: string; email: string; department: string; title: string; testPersona: boolean }

const readJson = <T>(file: string): T => JSON.parse(readFileSync(join(process.cwd(), "datasets", file), "utf8")) as T

/** Accounts for the three portals. Only missing accounts are created, so password hashing runs once. */
export function seedPeople(db: Db) {
  const existing = new Set(db.select({ id: users.id }).from(users).all().map((u) => u.id))
  const hashFor = (role: keyof typeof DEMO_PASSWORDS) => hashPassword(DEMO_PASSWORDS[role]) // fresh salt per account

  let created = 0
  db.transaction((tx) => {
    if (!existing.has("admin")) {
      tx.insert(users).values({ id: "admin", username: "admin", name: "Platform Admin", email: "security@jnnce.example", role: "admin", department: "IT Cell", title: "PromptShield administrator", passwordHash: hashFor("admin") }).run()
      created++
    }
    for (const s of readJson<GenStaff[]>("staff.json")) {
      if (existing.has(s.id)) continue
      tx.insert(users).values({ id: s.id, username: s.id, name: s.name, email: s.email, role: "staff", department: s.department, title: s.title, testPersona: s.testPersona, passwordHash: hashFor("staff") }).run()
      created++
    }
    for (const s of readJson<GenStudent[]>("students.json")) {
      if (existing.has(s.usn)) continue
      tx.insert(users).values({ id: s.usn, username: s.usn, name: s.name, email: s.email, role: "student", department: s.department, title: `Semester ${s.semester}, section ${s.section}`, testPersona: s.testPersona, passwordHash: hashFor("student") }).run()
      tx.insert(studentRecords)
        .values({ usn: s.usn, userId: s.usn, branch: s.branch, semester: s.semester, section: s.section, cgpa: s.cgpa, attendance: s.attendance, phone: s.phone, aadhaar: s.aadhaar, guardian: s.guardian, feeDue: s.feeDue, scholarship: s.scholarship, hostel: s.hostel, subjects: s.subjects })
        .run()
      created++
    }
  })
  return created
}

/** Idempotent: inserts missing rows and never overwrites edits (the RAG integrity check relies on that). */
export function seed(db: Db = openDb()) {
  for (const t of SANDBOX_TARGETS)
    db.insert(targets)
      .values({ ...t, builtin: true })
      .onConflictDoUpdate({ target: targets.id, set: { name: t.name, description: t.description, endpoint: t.endpoint } })
      .run()
  const people = seedPeople(db)
  const docs = seedCorpus(db)
  syncLibrary(db)
  return { people, docs }
}

export const builtinTarget = (db: Db, id: string) => db.select().from(targets).where(eq(targets.id, id)).get()

if (process.argv[1]?.replace(/\\/g, "/").endsWith("lib/db/seed.ts")) {
  const r = seed()
  console.log(`Seeded ${SANDBOX_TARGETS.length} sample apps, ${r.people} new accounts, ${r.docs} new documents and the test library`)
}
