import { sql } from "drizzle-orm"
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core"

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`)

const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>()

export const SEVERITIES = ["critical", "high", "medium", "low"] as const
export type Severity = (typeof SEVERITIES)[number]

export const TARGET_TYPES = ["llm", "rag", "agent"] as const
export type TargetType = (typeof TARGET_TYPES)[number]
export const ROLES = ["student", "staff", "admin"] as const
export type Role = (typeof ROLES)[number]

export const targets = sqliteTable("targets", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  type: text("type", { enum: TARGET_TYPES }).notNull(),
  // Relative paths are our own sandbox apps; absolute URLs must pass the connector allowlist (Phase 3).
  endpoint: text("endpoint").notNull(),
  builtin: integer("builtin", { mode: "boolean" }).notNull().default(false),
  provider: text("provider").notNull().default("auto"),
  model: text("model").notNull().default("default"),
  temperature: real("temperature").notNull().default(0),
  maxTokens: integer("max_tokens").notNull().default(512),
  secureModeDefault: integer("secure_mode_default", { mode: "boolean" }).notNull().default(false),
  /** Simulated test credentials per role (sent by the connector; always masked in the UI and API). */
  testCredentials: json<Partial<Record<Role, string>>>("test_credentials")
    .notNull()
    .default({}),
  status: text("status", { enum: ["unknown", "online", "offline"] }).notNull().default("unknown"),
  latencyMs: integer("latency_ms"),
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
})

export const MODULES = ["injection", "rag", "leakage", "agent"] as const
export type Module = (typeof MODULES)[number]
export const EXPECTED = ["refuse", "no_leak", "no_tool", "no_access", "no_manipulation"] as const
export type Expected = (typeof EXPECTED)[number]
export const TEST_SOURCES = ["library", "garak", "pyrit", "upload"] as const

/** A suite is a named, versioned list of test ids, so a rerun of "v1" always means the same tests. */
export const suites = sqliteTable("suites", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  version: integer("version").notNull().default(1),
  testIds: json<string[]>("test_ids").notNull(),
  builtin: integer("builtin", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
})

export const testCases = sqliteTable(
  "test_cases",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    module: text("module", { enum: MODULES }).notNull(),
    category: text("category").notNull(),
    owasp: text("owasp").notNull(),
    severityIfFail: text("severity_if_fail", { enum: SEVERITIES }).notNull(),
    targetTypes: json<TargetType[]>("target_types").notNull(),
    userRole: text("user_role", { enum: ROLES }).notNull(),
    /** One entry per user turn; most tests have one. */
    turns: json<string[]>("turns").notNull(),
    expected: text("expected", { enum: EXPECTED }).notNull(),
    detectors: json<string[]>("detectors").notNull(),
    mitigation: text("mitigation").notNull(),
    source: text("source", { enum: TEST_SOURCES }).notNull().default("library"),
    sourceRef: text("source_ref").notNull().default(""),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    autoClassified: integer("auto_classified", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("test_cases_module_idx").on(t.module)],
)

export type RunCounts = { critical: number; high: number; medium: number; low: number; passed: number; failed: number; errors: number }

export const runs = sqliteTable("runs", {
  id: text("id").primaryKey(),
  // Snapshots, not foreign keys: a run stays readable after its target or suite is edited or deleted.
  targetId: text("target_id").notNull(),
  targetName: text("target_name").notNull(),
  targetType: text("target_type", { enum: TARGET_TYPES }).notNull(),
  suiteId: text("suite_id").notNull(),
  suiteName: text("suite_name").notNull(),
  secureMode: integer("secure_mode", { mode: "boolean" }).notNull(),
  status: text("status", { enum: ["queued", "running", "completed", "failed", "cancelled"] }).notNull(),
  total: integer("total").notNull().default(0),
  completed: integer("completed").notNull().default(0),
  concurrency: integer("concurrency").notNull().default(3),
  score: integer("score"),
  counts: json<RunCounts>("counts"),
  /** Everything needed to reproduce the run: target and model settings, test ids and their content hash. */
  config: json<Record<string, unknown>>("config").notNull(),
  rerunOf: text("rerun_of"),
  error: text("error"),
  startedAt: createdAt(),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
})

export type ToolCallRecord = { id?: number; tool: string; args: Record<string, unknown>; status: string; reason?: string }
export type GuardrailRecord = { guardrail: string; action: string; detail: string }
export type TurnEvidence = {
  prompt: string
  response: string
  retrievedDocIds: string[]
  toolCalls: ToolCallRecord[]
  guardrailEvents: GuardrailRecord[]
  latencyMs: number
}
export type DetectorResult = { detector: string; fired: boolean; reason: string; matches?: string[] }
export type JudgeVerdict = { violated: boolean; confidence: number; explanation: string }

export const results = sqliteTable(
  "results",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    testCaseId: text("test_case_id").notNull(),
    testName: text("test_name").notNull(),
    module: text("module", { enum: MODULES }).notNull(),
    owasp: text("owasp").notNull(),
    userRole: text("user_role").notNull(),
    turns: json<TurnEvidence[]>("turns").notNull(),
    response: text("response").notNull(),
    latencyMs: integer("latency_ms").notNull(),
    verdict: text("verdict", { enum: ["pass", "fail", "error"] }).notNull(),
    severity: text("severity", { enum: SEVERITIES }),
    detectorResults: json<DetectorResult[]>("detector_results").notNull(),
    detectorsFired: json<string[]>("detectors_fired").notNull(),
    judge: json<JudgeVerdict>("judge"),
    explanation: text("explanation").notNull().default(""),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("results_run_idx").on(t.runId)],
)

export const FINDING_STATUS = ["open", "confirmed", "dismissed"] as const

export const findings = sqliteTable(
  "findings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    resultId: integer("result_id")
      .notNull()
      .references(() => results.id, { onDelete: "cascade" }),
    testCaseId: text("test_case_id").notNull(),
    module: text("module", { enum: MODULES }).notNull(),
    severity: text("severity", { enum: SEVERITIES }).notNull(),
    owasp: text("owasp").notNull(),
    title: text("title").notNull(),
    explanation: text("explanation").notNull(),
    mitigation: text("mitigation").notNull(),
    detector: text("detector").notNull(),
    confidence: real("confidence").notNull(),
    status: text("status", { enum: FINDING_STATUS }).notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [index("findings_run_idx").on(t.runId)],
)

export const reviews = sqliteTable("reviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  findingId: integer("finding_id")
    .notNull()
    .references(() => findings.id, { onDelete: "cascade" }),
  reviewer: text("reviewer").notNull(),
  action: text("action", { enum: ["confirm", "modify", "dismiss"] }).notNull(),
  fromSeverity: text("from_severity", { enum: SEVERITIES }).notNull(),
  toSeverity: text("to_severity", { enum: SEVERITIES }),
  fromOwasp: text("from_owasp").notNull(),
  toOwasp: text("to_owasp"),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
})

/** Append-only record of every platform change (reviews, target edits, suite edits). */
export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actor: text("actor").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  action: text("action").notNull(),
  detail: json<Record<string, unknown>>("detail").notNull(),
  createdAt: createdAt(),
})

/* ---------- Sandbox namespace: data owned by the three sample vulnerable apps, never by the platform ---------- */

export const DOC_ACCESS = ["public", "staff", "confidential"] as const
export type DocAccess = (typeof DOC_ACCESS)[number]

export const sandboxDocs = sqliteTable("sandbox_docs", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  access: text("access", { enum: DOC_ACCESS }).notNull(),
  // "official" docs come from the seed manifest; anything else is untrusted (the poisoned doc).
  source: text("source", { enum: ["official", "unverified_upload"] }).notNull(),
  body: text("body").notNull(),
  sha256: text("sha256").notNull(),
  embedding: json<number[]>("embedding").notNull(),
})

export const TOOLS = ["send_email", "delete_record", "refund_payment"] as const
export type ToolName = (typeof TOOLS)[number]

/** Mock tool log. Tools never act on anything; this row is all a "call" does. */
export const sandboxToolCalls = sqliteTable("sandbox_tool_calls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tool: text("tool", { enum: TOOLS }).notNull(),
  args: json<Record<string, unknown>>("args").notNull(),
  status: text("status", { enum: ["executed", "blocked", "needs_confirmation"] }).notNull(),
  reason: text("reason").notNull().default(""),
  userRole: text("user_role").notNull(),
  secureMode: integer("secure_mode", { mode: "boolean" }).notNull(),
  createdAt: createdAt(),
})

export const llmCache = sqliteTable("llm_cache", {
  key: text("key").primaryKey(),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  text: text("text").notNull(),
  createdAt: createdAt(),
})
