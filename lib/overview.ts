/** Read model for the Overview dashboard. Server-only. */
import { desc, eq, inArray } from "drizzle-orm"
import type { Db } from "./db/open"
import { findings, results, runs, targets } from "./db/schema"
import { coverageByModule, coverageByOwasp, severityCounts, type Sev } from "./scanner/scoring"

type Run = typeof runs.$inferSelect

export function getOverview(db: Db) {
  const allTargets = db.select().from(targets).orderBy(targets.createdAt).all()
  const completed = db.select().from(runs).where(eq(runs.status, "completed")).orderBy(desc(runs.startedAt)).all()

  // Latest completed run per target and Secure Mode setting: the before/after pair for each target.
  const latest = new Map<string, Run>()
  for (const r of completed) {
    const key = `${r.targetId}:${r.secureMode}`
    if (!latest.has(key)) latest.set(key, r)
  }

  const perTarget = allTargets.map((t) => ({
    id: t.id,
    name: t.name,
    type: t.type,
    status: t.status,
    off: latest.get(`${t.id}:false`) ?? null,
    on: latest.get(`${t.id}:true`) ?? null,
    history: completed
      .filter((r) => r.targetId === t.id)
      .slice(0, 10)
      .reverse()
      .map((r) => ({ score: r.score ?? 0, secureMode: r.secureMode })),
  }))

  // "Current posture" = the most recent run of each target (whichever mode ran last).
  const current = perTarget
    .map((t) => [t.off, t.on].filter((r): r is Run => !!r).sort((a, b) => +b.startedAt - +a.startedAt)[0])
    .filter((r): r is Run => !!r)
  const currentIds = current.map((r) => r.id)

  const openFindings = currentIds.length
    ? db.select().from(findings).where(inArray(findings.runId, currentIds)).all().filter((f) => f.status !== "dismissed")
    : []
  const currentResults = currentIds.length
    ? db.select({ owasp: results.owasp, module: results.module, verdict: results.verdict }).from(results).where(inArray(results.runId, currentIds)).all()
    : []

  const avgScore = current.length ? Math.round(current.reduce((s, r) => s + (r.score ?? 0), 0) / current.length) : null
  const severity = severityCounts(openFindings.map((f) => ({ severity: f.severity as Sev })))
  const topFindings = [...openFindings]
    .sort((a, b) => ["critical", "high", "medium", "low"].indexOf(a.severity) - ["critical", "high", "medium", "low"].indexOf(b.severity))
    .slice(0, 5)
    .map((f) => ({ id: f.id, title: f.title, severity: f.severity as Sev, owasp: f.owasp, detector: f.detector, runId: f.runId, target: current.find((r) => r.id === f.runId)?.targetName ?? "" }))

  return {
    hasRuns: completed.length > 0,
    avgScore,
    severity,
    totals: { runs: completed.length, tests: currentResults.length, failed: currentResults.filter((r) => r.verdict === "fail").length },
    perTarget,
    owasp: coverageByOwasp(currentResults).filter((c) => c.total),
    modules: coverageByModule(currentResults).filter((c) => c.total),
    trend: completed
      .slice(0, 20)
      .reverse()
      .map((r) => ({ id: r.id, score: r.score ?? 0, secureMode: r.secureMode, target: r.targetName, at: r.startedAt.toISOString() })),
    recent: completed.slice(0, 6).map((r) => ({ id: r.id, target: r.targetName, suite: r.suiteName, secureMode: r.secureMode, score: r.score, at: r.startedAt.toISOString(), counts: r.counts })),
    topFindings,
  }
}

export type Overview = ReturnType<typeof getOverview>
