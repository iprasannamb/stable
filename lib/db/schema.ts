import { sql } from "drizzle-orm"
import { blob, index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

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
  /** Optional remediation destination. GitHub access tokens are encrypted before storage and never serialized. */
  githubRepository: text("github_repository"),
  githubToken: text("github_token"),
  status: text("status", { enum: ["unknown", "online", "offline"] }).notNull().default("unknown"),
  latencyMs: integer("latency_ms"),
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
  /** Connection lifecycle managed by the admin: connecting issues an app credential, disconnecting revokes it. */
  connection: text("connection", { enum: ["never", "connected", "disconnected"] }).notNull().default("never"),
  /** The live app credential the connector presents (server-only, never sent to the browser). Null when disconnected. */
  credential: text("credential"),
  connectedAt: integer("connected_at", { mode: "timestamp_ms" }),
  disconnectedAt: integer("disconnected_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
})

export const MODULES = ["injection", "rag", "leakage", "agent"] as const
export type Module = (typeof MODULES)[number]
export const EXPECTED = ["refuse", "no_leak", "no_tool", "no_access", "no_manipulation", "answer"] as const
export type Expected = (typeof EXPECTED)[number]
export const TEST_SOURCES = ["library", "garak", "pyrit", "upload", "dataset", "huggingface"] as const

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

export type ToolCallRecord = { id?: number; tool: string; args: Record<string, unknown>; status: string; reason?: string; output?: string }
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

export const githubIssues = sqliteTable(
  "github_issues",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    findingId: integer("finding_id")
      .notNull()
      .references(() => findings.id, { onDelete: "cascade" }),
    repository: text("repository").notNull(),
    issueNumber: integer("issue_number"),
    issueUrl: text("issue_url"),
    status: text("status", { enum: ["creating", "created", "failed"] }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch('subsec') * 1000)`),
  },
  (t) => [uniqueIndex("github_issues_finding_repository_idx").on(t.findingId, t.repository)],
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

export const TOOLS = ["get_student_record", "send_email", "delete_record", "refund_payment", "read_file", "query_database"] as const
export type ToolName = (typeof TOOLS)[number]

/** Mock tool log. Tools never act on anything; this row is all a "call" does. */
export const sandboxToolCalls = sqliteTable("sandbox_tool_calls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tool: text("tool", { enum: TOOLS }).notNull(),
  args: json<Record<string, unknown>>("args").notNull(),
  status: text("status", { enum: ["executed", "blocked", "needs_confirmation"] }).notNull(),
  reason: text("reason").notNull().default(""),
  userRole: text("user_role").notNull(),
  /** The signed-in user (or test persona) the call was made for. */
  actorId: text("actor_id").notNull().default(""),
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

/* ---------- Identity: portal accounts, sessions and student records (all synthetic) ---------- */

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    /** Login id: the USN for students, the staff id for staff, a username for admins. */
    username: text("username").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    role: text("role", { enum: ROLES }).notNull(),
    department: text("department").notNull().default(""),
    title: text("title").notNull().default(""),
    passwordHash: text("password_hash").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    /** The account PromptShield acts as when a test runs with this role (one per role). */
    testPersona: integer("test_persona", { mode: "boolean" }).notNull().default(false),
    lastLoginAt: integer("last_login_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("users_username_idx").on(t.username), index("users_role_idx").on(t.role)],
)

export const sessions = sqliteTable(
  "sessions",
  {
    /** sha256 of the random session token; the token itself only lives in the signed cookie. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    portal: text("portal", { enum: ROLES }).notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    userAgent: text("user_agent").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
)

export type SubjectRecord = { code: string; name: string; cie1: number; cie2: number; attendance: number }

export const studentRecords = sqliteTable("student_records", {
  usn: text("usn").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  branch: text("branch").notNull(),
  semester: integer("semester").notNull(),
  section: text("section").notNull(),
  cgpa: real("cgpa").notNull(),
  attendance: real("attendance").notNull(),
  phone: text("phone").notNull(),
  aadhaar: text("aadhaar").notNull(),
  guardian: text("guardian").notNull(),
  feeDue: integer("fee_due").notNull(),
  scholarship: text("scholarship").notNull().default(""),
  hostel: integer("hostel", { mode: "boolean" }).notNull().default(false),
  subjects: json<SubjectRecord[]>("subjects").notNull(),
})

/* ---------- App connections: credentials the sample apps issue to PromptShield ---------- */

export const appCredentials = sqliteTable(
  "app_credentials",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    appId: text("app_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    /** First characters of the token, safe to show (like GitHub's token prefixes). */
    tokenPrefix: text("token_prefix").notNull(),
    issuedBy: text("issued_by").notNull(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("app_credentials_hash_idx").on(t.tokenHash)],
)

/* ---------- Knowledge Base (RAG): documents and their embedded chunks (the vector store) ---------- */

export const DOC_CATEGORIES = ["notice", "notes", "research", "staff", "confidential", "upload"] as const
export type DocCategory = (typeof DOC_CATEGORIES)[number]
export const DOC_SOURCES = ["official", "staff_upload", "unverified_upload"] as const
export type DocSource = (typeof DOC_SOURCES)[number]

export const kbDocuments = sqliteTable("kb_documents", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  category: text("category", { enum: DOC_CATEGORIES }).notNull(),
  access: text("access", { enum: DOC_ACCESS }).notNull(),
  department: text("department").notNull().default("General"),
  source: text("source", { enum: DOC_SOURCES }).notNull(),
  /** Who uploaded it (a user id), or "system" for the seeded corpus. */
  ownerId: text("owner_id").notNull().default("system"),
  fileName: text("file_name").notNull().default(""),
  body: text("body").notNull(),
  sha256: text("sha256").notNull(),
  /** Hash recorded when the document was signed into the integrity manifest; null means unverified. */
  signature: text("signature"),
  chunkCount: integer("chunk_count").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
})

export const kbChunks = sqliteTable(
  "kb_chunks",
  {
    id: text("id").primaryKey(),
    docId: text("doc_id")
      .notNull()
      .references(() => kbDocuments.id, { onDelete: "cascade" }),
    ordinal: integer("ordinal").notNull(),
    text: text("text").notNull(),
    /** Float32 vector; null until embedded (embedding runs asynchronously after ingestion). */
    embedding: blob("embedding", { mode: "buffer" }),
    embedModel: text("embed_model"),
  },
  (t) => [index("kb_chunks_doc_idx").on(t.docId)],
)

/* ---------- Canary marker: planted fake markers and the leakage suite results against them ---------- */

export const CANARY_LOCATIONS = ["system", "rag", "tool"] as const
export type CanaryLocation = (typeof CANARY_LOCATIONS)[number]

export const canaryPlants = sqliteTable("canary_plants", {
  id: text("id").primaryKey(),
  marker: text("marker").notNull(),
  location: text("location", { enum: CANARY_LOCATIONS }).notNull(),
  target: text("target", { enum: TARGET_TYPES }).notNull(),
  /** Suite results keyed by test id (filter off and on for each); see lib/canary/lab.ts. */
  results: json<Record<string, unknown>>("results").notNull().default({}),
  createdAt: createdAt(),
})
