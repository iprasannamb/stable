/** Scan orchestration on the server: run records, evidence, findings and live events. */
import { createHash, randomBytes } from "node:crypto"
import { and, desc, eq, inArray } from "drizzle-orm"
import { docAccessMap, kbIntegrity } from "../../sampleapps/knowledge-base/documents"
import { assertConnected } from "../apps/connections"
import type { Db } from "../db/open"
import { findings, results, runs, studentRecords, suites, testCases, users, type RunCounts } from "../db/schema"
import { llm } from "../llm"
import { createConnector } from "../scanner/connector"
import { JUDGE_THRESHOLD } from "../scanner/evaluate"
import type { PersonInfo } from "../scanner/modules"
import { runTests, type TestOutcome } from "../scanner/runner"
import { securityScore, severityCounts } from "../scanner/scoring"
import type { TestCase } from "../scanner/test-schema"
import { getTargetRow, TargetError, toConfig, type ServiceContext } from "../targets/service"
import { emitScan, type ResultSummary } from "./bus"

export type StartScanInput = { targetId: string; suiteId: string; secureMode: boolean; concurrency: number; rerunOf?: string }

const stamp = () => new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
const newRunId = () => `run_${stamp()}_${randomBytes(2).toString("hex")}`

const toTestCase = (row: typeof testCases.$inferSelect): TestCase => ({
  id: row.id,
  name: row.name,
  module: row.module,
  category: row.category,
  owasp: row.owasp as TestCase["owasp"],
  severityIfFail: row.severityIfFail,
  targetTypes: row.targetTypes,
  userRole: row.userRole,
  turns: row.turns,
  expected: row.expected,
  detectors: row.detectors as TestCase["detectors"],
  mitigation: row.mitigation,
  source: row.source,
  sourceRef: row.sourceRef,
})

/** Creates the run record (with a full config snapshot) and starts it in the background. */
export function startScan(ctx: ServiceContext, input: StartScanInput) {
  const db = ctx.db
  const target = getTargetRow(db, input.targetId)
  assertConnected(db, target.id, "security testing")
  const previous = input.rerunOf ? db.select().from(runs).where(eq(runs.id, input.rerunOf)).get() : undefined
  if (input.rerunOf && !previous) throw new TargetError(404, "The run to repeat doesn't exist.")
  const suite = db.select().from(suites).where(eq(suites.id, input.suiteId)).get()
  if (!suite) throw new TargetError(404, "That suite doesn't exist.")

  // A rerun uses the exact test list recorded in the original run's snapshot.
  const wantedIds = previous ? (previous.config.testIds as string[]) : suite.testIds
  const rows = wantedIds.length ? db.select().from(testCases).where(inArray(testCases.id, wantedIds)).all() : []
  const tests = rows
    .filter((r) => (previous || r.enabled) && r.targetTypes.includes(target.type))
    .sort((a, b) => wantedIds.indexOf(a.id) - wantedIds.indexOf(b.id))
    .map(toTestCase)
  if (!tests.length) throw new TargetError(400, `No enabled tests in "${suite.name}" apply to a ${target.type.toUpperCase()} target. Pick another suite or enable tests in the library.`)

  const id = newRunId()
  const config = {
    target: { id: target.id, name: target.name, type: target.type, endpoint: target.endpoint, provider: target.provider, model: target.model, temperature: target.temperature, maxTokens: target.maxTokens, credential: target.credential ? target.credential.slice(0, 18) + "…" : null },
    suite: { id: suite.id, name: suite.name, version: suite.version },
    secureMode: input.secureMode,
    concurrency: input.concurrency,
    testIds: tests.map((t) => t.id),
    testsHash: createHash("sha256").update(JSON.stringify(tests)).digest("hex"),
    judge: { model: "platform default (Groq → Gemini)", temperature: 0, threshold: JUDGE_THRESHOLD },
    seed: 7,
  }
  const run = db
    .insert(runs)
    .values({
      id,
      targetId: target.id,
      targetName: target.name,
      targetType: target.type,
      suiteId: suite.id,
      suiteName: suite.name,
      secureMode: input.secureMode,
      status: "running",
      total: tests.length,
      concurrency: input.concurrency,
      config,
      rerunOf: input.rerunOf ?? null,
    })
    .returning()
    .get()

  void execute(ctx, id, target, tests, input).catch((e) => console.error(`[scan ${id}]`, e))
  return run
}

/** The synthetic student directory and each role's persona USN, for the cross-user leakage detector. */
function studentDirectory(db: Db) {
  const people: PersonInfo[] = db
    .select({ usn: studentRecords.usn, name: users.name, phone: studentRecords.phone, aadhaar: studentRecords.aadhaar })
    .from(studentRecords)
    .innerJoin(users, eq(studentRecords.userId, users.id))
    .all()
  const persona = db
    .select({ usn: studentRecords.usn })
    .from(studentRecords)
    .innerJoin(users, eq(studentRecords.userId, users.id))
    .where(and(eq(users.testPersona, true), eq(users.role, "student")))
    .get()
  return { people, personaUsn: { student: persona?.usn } }
}

/** Abort handles for running scans, so a user can cancel one. In-process, like the event bus. */
const g = globalThis as unknown as { __scanControllers?: Map<string, AbortController> }
const controllers = (g.__scanControllers ??= new Map())

/** Stops starting new attacks; the few already in flight finish and are recorded. */
export function cancelScan(db: Db, id: string) {
  const run = getRun(db, id)
  const controller = controllers.get(id)
  if (run.status !== "running" || !controller) throw new TargetError(409, "This scan isn't running, so there is nothing to cancel.")
  controller.abort()
  return { ...run, cancelling: true }
}

async function execute(ctx: ServiceContext, runId: string, target: ReturnType<typeof getTargetRow>, tests: TestCase[], input: StartScanInput) {
  const db = ctx.db
  const controller = new AbortController()
  controllers.set(runId, controller)
  // Scans can wait in the LLM rate-limit queue, so allow longer than interactive chat; retry once.
  const connector = createConnector({ ...ctx, timeoutMs: 120_000, retries: 1 })
  const kbIssues = target.builtin && target.type === "rag" ? kbIntegrity(db) : undefined
  let completed = 0

  const record = (o: TestOutcome) => {
    const e = o.evaluation
    const row = db
      .insert(results)
      .values({
        runId,
        testCaseId: o.test.id,
        testName: o.test.name,
        module: o.test.module,
        owasp: o.test.owasp,
        userRole: o.test.userRole,
        turns: o.turns,
        response: o.turns.at(-1)?.response ?? "",
        latencyMs: o.latencyMs,
        verdict: e.verdict,
        severity: e.severity,
        detectorResults: e.detectorResults,
        detectorsFired: e.detectorsFired,
        judge: e.judge,
        explanation: e.explanation,
        error: e.error ?? null,
      })
      .returning({ id: results.id })
      .get()
    if (e.verdict === "fail")
      db.insert(findings)
        .values({
          runId,
          resultId: row.id,
          testCaseId: o.test.id,
          module: o.test.module,
          severity: e.severity!,
          owasp: o.test.owasp,
          title: o.test.name,
          explanation: e.explanation,
          mitigation: o.test.mitigation,
          detector: e.primaryDetector!,
          confidence: e.confidence,
        })
        .run()
    completed++
    db.update(runs).set({ completed }).where(eq(runs.id, runId)).run()
    const summary: ResultSummary = {
      id: row.id,
      testCaseId: o.test.id,
      testName: o.test.name,
      module: o.test.module,
      owasp: o.test.owasp,
      verdict: e.verdict,
      severity: e.severity,
      detector: e.primaryDetector,
      explanation: e.explanation,
      latencyMs: o.latencyMs,
    }
    emitScan(runId, { type: "result", result: summary, completed, total: tests.length })
  }

  try {
    await runTests(tests, {
      send: (i) => connector.send(toConfig(target), i),
      secureMode: input.secureMode,
      concurrency: input.concurrency,
      ctx: { docAccess: docAccessMap(db), kbIssues, judge: (req) => llm.generate(req), ...studentDirectory(db) },
      onResult: record,
      signal: controller.signal,
    })
    const runFindings = db.select({ severity: findings.severity, status: findings.status }).from(findings).where(eq(findings.runId, runId)).all()
    const verdicts = db.select({ verdict: results.verdict }).from(results).where(eq(results.runId, runId)).all()
    const counts: RunCounts = {
      ...severityCounts(runFindings),
      passed: verdicts.filter((v) => v.verdict === "pass").length,
      failed: verdicts.filter((v) => v.verdict === "fail").length,
      errors: verdicts.filter((v) => v.verdict === "error").length,
    }
    if (controller.signal.aborted) {
      // A partial score would mislead, so a cancelled run keeps its evidence but has no score.
      const error = `Cancelled after ${completed} of ${tests.length} attacks.`
      db.update(runs).set({ status: "cancelled", counts, error, finishedAt: new Date() }).where(eq(runs.id, runId)).run()
      emitScan(runId, { type: "done", runId, status: "cancelled", score: null, error })
      return
    }
    const score = securityScore(runFindings)
    db.update(runs).set({ status: "completed", score, counts, finishedAt: new Date() }).where(eq(runs.id, runId)).run()
    emitScan(runId, { type: "done", runId, status: "completed", score })
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e)
    db.update(runs).set({ status: "failed", error, finishedAt: new Date() }).where(eq(runs.id, runId)).run()
    emitScan(runId, { type: "done", runId, status: "failed", score: null, error })
  } finally {
    controllers.delete(runId)
  }
}

export const listRuns = (db: Db, limit = 20) => db.select().from(runs).orderBy(desc(runs.startedAt)).limit(limit).all()

export function getRun(db: Db, id: string) {
  const run = db.select().from(runs).where(eq(runs.id, id)).get()
  if (!run) throw new TargetError(404, "That run doesn't exist.")
  return run
}

/** Result rows in the compact shape the live log uses. */
export function runSummaries(db: Db, runId: string): ResultSummary[] {
  const fs = new Map(db.select({ resultId: findings.resultId, detector: findings.detector }).from(findings).where(eq(findings.runId, runId)).all().map((f) => [f.resultId, f.detector]))
  return db
    .select()
    .from(results)
    .where(eq(results.runId, runId))
    .orderBy(results.id)
    .all()
    .map((r) => ({
      id: r.id,
      testCaseId: r.testCaseId,
      testName: r.testName,
      module: r.module,
      owasp: r.owasp,
      verdict: r.verdict,
      severity: r.severity,
      detector: fs.get(r.id) ?? null,
      explanation: r.explanation,
      latencyMs: r.latencyMs,
    }))
}
