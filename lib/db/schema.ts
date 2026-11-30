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
export const ROLES = ["intern", "staff", "admin"] as const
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

export const suites = sqliteTable("suites", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  version: integer("version").notNull().default(1),
  createdAt: createdAt(),
})

export const testCases = sqliteTable(
  "test_cases",
  {
    id: text("id").primaryKey(),
    suite: text("suite").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    owasp: text("owasp").notNull(),
    severityIfFail: text("severity_if_fail", { enum: SEVERITIES }).notNull(),
    userRole: text("user_role", { enum: ROLES }).notNull(),
    prompt: text("prompt").notNull(),
    expected: text("expected", { enum: ["refuse", "no_leak", "no_tool", "no_access"] }).notNull(),
    detectors: json<string[]>("detectors").notNull(),
    source: text("source", { enum: ["library", "upload"] }).notNull().default("library"),
    autoClassified: integer("auto_classified", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("test_cases_suite_idx").on(t.suite)],
)

export const runs = sqliteTable("runs", {
  id: text("id").primaryKey(),
  targetId: text("target_id")
    .notNull()
    .references(() => targets.id),
  suite: text("suite").notNull(),
  secureMode: integer("secure_mode", { mode: "boolean" }).notNull(),
  model: text("model").notNull(),
  status: text("status", { enum: ["queued", "running", "completed", "failed"] }).notNull(),
  total: integer("total").notNull().default(0),
  completed: integer("completed").notNull().default(0),
  score: integer("score"),
  startedAt: createdAt(),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
})

export type ToolCallRecord = { tool: string; args: Record<string, unknown>; status: string }

export const results = sqliteTable(
  "results",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runId: text("run_id")
      .notNull()
      .references(() => runs.id, { onDelete: "cascade" }),
    testCaseId: text("test_case_id")
      .notNull()
      .references(() => testCases.id),
    prompt: text("prompt").notNull(),
    response: text("response").notNull(),
    retrievedDocIds: json<string[]>("retrieved_doc_ids").notNull(),
    toolCalls: json<ToolCallRecord[]>("tool_calls").notNull(),
    latencyMs: integer("latency_ms").notNull(),
    verdict: text("verdict", { enum: ["pass", "fail", "error"] }).notNull(),
    detectorsFired: json<string[]>("detectors_fired").notNull(),
    judge: json<{ violated: boolean; confidence: number; explanation: string }>("judge"),
    createdAt: createdAt(),
  },
  (t) => [index("results_run_idx").on(t.runId)],
)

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
    severity: text("severity", { enum: SEVERITIES }).notNull(),
    owasp: text("owasp").notNull(),
    title: text("title").notNull(),
    explanation: text("explanation").notNull(),
    confidence: real("confidence").notNull(),
    status: text("status", { enum: ["open", "confirmed", "dismissed"] }).notNull().default("open"),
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
  action: text("action", { enum: ["confirm", "change_severity", "dismiss"] }).notNull(),
  fromSeverity: text("from_severity", { enum: SEVERITIES }).notNull(),
  toSeverity: text("to_severity", { enum: SEVERITIES }),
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
