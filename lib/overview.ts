/** Read model for the Overview dashboard. Server-only; reads scan data, never changes it. */
import { desc, inArray } from "drizzle-orm"
import type { Db } from "./db/open"
import { findings, MODULES, results, runs, SEVERITIES, targets } from "./db/schema"

type Run = typeof runs.$inferSelect
export type PassFail = { pass: number; fail: number }

const SERIES_LIMIT = 30
const TABLE_LIMIT = 50

export function getOverview(db: Db) {
  const targetRows = db.select({ id: targets.id, name: targets.name, type: targets.type, builtin: targets.builtin }).from(targets).all()
  const targetInfo = new Map(targetRows.map((t) => [t.id, t]))
  const allRuns = db.select().from(runs).orderBy(desc(runs.startedAt)).limit(TABLE_LIMIT).all()
  const completed = allRuns.filter((r) => r.status === "completed")

  // Pass/fail per run and module, for every run we show.
  const ids = allRuns.map((r) => r.id)
  const perRun = new Map<string, Record<string, PassFail>>()
  if (ids.length)
    for (const r of db.select({ runId: results.runId, module: results.module, verdict: results.verdict }).from(results).where(inArray(results.runId, ids)).all()) {
      if (r.verdict === "error") continue
      const mods = perRun.get(r.runId) ?? {}
      const pf = (mods[r.module] ??= { pass: 0, fail: 0 })
      pf[r.verdict === "pass" ? "pass" : "fail"]++
      perRun.set(r.runId, mods)
    }
  const sum = (mods: Record<string, PassFail> | undefined, keys: string[]) =>
    keys.reduce<PassFail>((acc, k) => ({ pass: acc.pass + (mods?.[k]?.pass ?? 0), fail: acc.fail + (mods?.[k]?.fail ?? 0) }), { pass: 0, fail: 0 })

  // Chronological series of completed runs for the metric tiles.
  const series = completed
    .slice(0, SERIES_LIMIT)
    .reverse()
    .map((r: Run) => {
      const mods = perRun.get(r.id)
      return {
        id: r.id,
        at: r.startedAt.toISOString(),
        target: r.targetName,
        secureMode: r.secureMode,
        score: r.score ?? 0,
        all: sum(mods, ["injection", "rag", "leakage", "agent"]),
        injection: sum(mods, ["injection"]),
        leakage: sum(mods, ["leakage"]),
        ragAgent: sum(mods, ["rag", "agent"]),
      }
    })

  // Current posture: the most recent completed run of each target.
  const latestPerTarget = new Map<string, Run>()
  for (const r of completed) if (!latestPerTarget.has(r.targetId)) latestPerTarget.set(r.targetId, r)
  const current = [...latestPerTarget.values()]
  const score = current.length ? Math.round(current.reduce((s, r) => s + (r.score ?? 0), 0) / current.length) : null

  const rows = allRuns.map((r) => {
    const mods = perRun.get(r.id) ?? {}
    return {
      id: r.id,
      targetId: r.targetId,
      targetName: r.targetName,
      targetType: r.targetType,
      builtin: targetInfo.get(r.targetId)?.builtin ?? false,
      targetExists: targetInfo.has(r.targetId),
      suiteId: r.suiteId,
      suiteName: r.suiteName,
      secureMode: r.secureMode,
      status: r.status,
      total: r.total,
      completed: r.completed,
      concurrency: r.concurrency,
      score: r.score,
      counts: r.counts,
      modules: Object.keys(mods).sort(),
      at: r.startedAt.toISOString(),
    }
  })

  // Per-target posture: latest Secure Mode off and on runs, module pass rates and open findings.
  const latestBy = (id: string, secure: boolean) => completed.find((r) => r.targetId === id && r.secureMode === secure) ?? null
  const surface = targetRows.map((t) => {
    const off = latestBy(t.id, false)
    const on = latestBy(t.id, true)
    const latest = completed.find((r) => r.targetId === t.id) ?? null
    const mods = latest ? (perRun.get(latest.id) ?? {}) : {}
    const open = Object.fromEntries(SEVERITIES.map((s) => [s, 0])) as Record<(typeof SEVERITIES)[number], number>
    if (latest)
      for (const f of db.select({ severity: findings.severity, status: findings.status }).from(findings).where(inArray(findings.runId, [latest.id])).all())
        if (f.status !== "dismissed") open[f.severity]++
    return {
      id: t.id,
      name: t.name,
      type: t.type,
      latestRunId: latest?.id ?? null,
      lastScanAt: latest?.startedAt.toISOString() ?? null,
      latestSecure: latest?.secureMode ?? false,
      scoreOff: off?.score ?? null,
      scoreOn: on?.score ?? null,
      modules: MODULES.map((m) => ({ module: m, pass: mods[m]?.pass ?? 0, fail: mods[m]?.fail ?? 0 })),
      open,
      lastStatus: allRuns.find((r) => r.targetId === t.id)?.status ?? null,
    }
  })

  return {
    score,
    current: current.map((r) => ({ target: r.targetName, score: r.score, secureMode: r.secureMode })),
    series,
    rows,
    surface,
  }
}

export type Overview = ReturnType<typeof getOverview>
export type OverviewSeriesPoint = Overview["series"][number]
export type OverviewRow = Overview["rows"][number]
export type SurfaceTarget = Overview["surface"][number]
