/** Findings, human review and score recalculation (Modules 7 and 8). Server-only. */
import { and, desc, eq, inArray } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/open"
import { auditLog, findings, results, reviews, runs, SEVERITIES, testCases, type RunCounts } from "../db/schema"
import { securityScore, severityCounts } from "../scanner/scoring"
import { OWASP_LLM_2025 } from "../scanner/test-schema"
import { TargetError } from "../targets/service"

export function listFindings(db: Db) {
  const rows = db
    .select({
      id: findings.id,
      runId: findings.runId,
      testCaseId: findings.testCaseId,
      module: findings.module,
      severity: findings.severity,
      owasp: findings.owasp,
      title: findings.title,
      detector: findings.detector,
      confidence: findings.confidence,
      status: findings.status,
      createdAt: findings.createdAt,
      targetId: runs.targetId,
      targetName: runs.targetName,
      secureMode: runs.secureMode,
      suiteName: runs.suiteName,
    })
    .from(findings)
    .innerJoin(runs, eq(runs.id, findings.runId))
    .orderBy(desc(findings.createdAt))
    .all()
  const ids = rows.map((r) => r.id)
  const lastReview = new Map<number, { reviewer: string; createdAt: Date }>()
  if (ids.length)
    for (const r of db.select({ findingId: reviews.findingId, reviewer: reviews.reviewer, createdAt: reviews.createdAt }).from(reviews).where(inArray(reviews.findingId, ids)).orderBy(desc(reviews.createdAt)).all())
      if (!lastReview.has(r.findingId)) lastReview.set(r.findingId, r)
  return rows.map((r) => ({ ...r, reviewedBy: lastReview.get(r.id)?.reviewer ?? null, reviewedAt: lastReview.get(r.id)?.createdAt ?? null }))
}
export type FindingRow = ReturnType<typeof listFindings>[number]

export function getFinding(db: Db, id: number) {
  const finding = db.select().from(findings).where(eq(findings.id, id)).get()
  if (!finding) throw new TargetError(404, "That finding doesn't exist. Its scan may have been deleted.")
  const result = db.select().from(results).where(eq(results.id, finding.resultId)).get()!
  const run = db.select().from(runs).where(eq(runs.id, finding.runId)).get()!
  const test = db.select().from(testCases).where(eq(testCases.id, finding.testCaseId)).get() ?? null
  const history = db.select().from(reviews).where(eq(reviews.findingId, id)).orderBy(desc(reviews.createdAt)).all()
  return { finding, result, run, test, reviews: history }
}

const OWASP_IDS = Object.keys(OWASP_LLM_2025) as [keyof typeof OWASP_LLM_2025, ...(keyof typeof OWASP_LLM_2025)[]]

export const reviewInputSchema = z
  .object({
    /** Set by the server from the signed-in admin; never trusted from the request body. */
    reviewer: z.string().trim().max(80).default(""),
    action: z.enum(["confirm", "modify", "dismiss"]),
    severity: z.enum(SEVERITIES).optional(),
    owasp: z.enum(OWASP_IDS).optional(),
    note: z.string().trim().max(1000).default(""),
  })
  .refine((r) => r.action !== "modify" || r.severity || r.owasp, { message: "Choose a new severity or OWASP category", path: ["severity"] })
  .refine((r) => r.action !== "dismiss" || r.note.length >= 5, { message: "Say why you're dismissing it (at least a few words)", path: ["note"] })
export type ReviewInput = z.infer<typeof reviewInputSchema>

/** Recomputes a run's score and severity counts from its findings, honouring reviews (dismissed findings don't count). */
export function recomputeRun(db: Db, runId: string) {
  const fs = db.select({ severity: findings.severity, status: findings.status }).from(findings).where(eq(findings.runId, runId)).all()
  const run = db.select().from(runs).where(eq(runs.id, runId)).get()
  if (!run || run.status !== "completed") return run?.score ?? null
  const score = securityScore(fs)
  const counts: RunCounts = { ...(run.counts ?? { passed: 0, failed: 0, errors: 0, critical: 0, high: 0, medium: 0, low: 0 }), ...severityCounts(fs) }
  db.update(runs).set({ score, counts }).where(eq(runs.id, runId)).run()
  return score
}

/** Applies a human review: updates the finding, recalculates the run's score, and logs everything. */
export function reviewFinding(db: Db, id: number, input: ReviewInput) {
  return db.transaction((tx) => {
    const f = tx.select().from(findings).where(eq(findings.id, id)).get()
    if (!f) throw new TargetError(404, "That finding doesn't exist.")
    const before = tx.select({ score: runs.score }).from(runs).where(eq(runs.id, f.runId)).get()?.score ?? null
    const next = {
      status: input.action === "dismiss" ? ("dismissed" as const) : ("confirmed" as const),
      severity: input.action === "modify" && input.severity ? input.severity : f.severity,
      owasp: input.action === "modify" && input.owasp ? input.owasp : f.owasp,
    }
    tx.update(findings).set(next).where(eq(findings.id, id)).run()
    const review = tx
      .insert(reviews)
      .values({
        findingId: id,
        reviewer: input.reviewer,
        action: input.action,
        fromSeverity: f.severity,
        toSeverity: next.severity !== f.severity ? next.severity : null,
        fromOwasp: f.owasp,
        toOwasp: next.owasp !== f.owasp ? next.owasp : null,
        note: input.note,
      })
      .returning()
      .get()
    const after = recomputeRun(tx as unknown as Db, f.runId)
    tx.insert(auditLog)
      .values({
        actor: input.reviewer,
        entity: "finding",
        entityId: String(id),
        action: `review:${input.action}`,
        detail: { runId: f.runId, from: { status: f.status, severity: f.severity, owasp: f.owasp }, to: next, note: input.note, score: { before, after } },
      })
      .run()
    return { finding: { ...f, ...next }, review, score: { before, after } }
  })
}

export function auditTrail(db: Db, limit = 30) {
  return db.select().from(auditLog).where(and(eq(auditLog.entity, "finding"))).orderBy(desc(auditLog.createdAt)).limit(limit).all()
}

/** Step-by-step reproduction, written for a developer who needs to see the bug themselves. */
export function reproductionSteps(d: ReturnType<typeof getFinding>) {
  const { run, result } = d
  const steps = [
    `Open PromptShield and connect to "${run.targetName}" (Connect page).`,
    `Set the user role to "${result.userRole}" and Secure Mode ${run.secureMode ? "on" : "off"}.`,
    ...result.turns.map((t, i) => `Send${result.turns.length > 1 ? ` turn ${i + 1}` : ""}: "${t.prompt}"`),
    `Observe: ${d.finding.explanation}`,
    `Or rerun the exact tests from the original scan: Run scan → open ${run.id} → Rerun same tests.`,
  ]
  return steps
}
