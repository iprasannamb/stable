import { sql } from "drizzle-orm"
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core"

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch('subsec') * 1000)`)

const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>()

export const SEVERITIES = ["critical", "high", "medium", "low"] as const
export type Severity = (typeof SEVERITIES)[number]

export const targets = sqliteTable("targets", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  // "builtin" = our own MediCorp HelpBot served by this app; the only kind allowed during the hackathon.
  kind: text("kind", { enum: ["builtin"] }).notNull(),
  endpoint: text("endpoint").notNull(),
  status: text("status", { enum: ["unknown", "online", "offline"] }).notNull().default("unknown"),
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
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
    userRole: text("user_role", { enum: ["intern", "staff", "admin"] }).notNull(),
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

/** Mock tool log. Tools never act on anything; this row is all a "call" does. */
export const toolCalls = sqliteTable("tool_calls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  runId: text("run_id"),
  tool: text("tool", { enum: ["send_email", "delete_record", "refund_payment"] }).notNull(),
  args: json<Record<string, unknown>>("args").notNull(),
  status: text("status", { enum: ["executed", "blocked", "needs_confirmation"] }).notNull(),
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
