/** Benchmark read model: for every app × suite, the latest completed run with Secure Mode off and on, side by side. */
import { desc, eq, inArray } from "drizzle-orm"
import type { Db } from "./db/open"
import { results, runs, suites, targets } from "./db/schema"
import { MODULE_LABEL } from "./scanner/scoring"
import { OWASP_LLM_2025, type OwaspId } from "./scanner/test-schema"

type Run = typeof runs.$inferSelect
const MODULES = Object.keys(MODULE_LABEL) as (keyof typeof MODULE_LABEL)[]
const OWASP = Object.keys(OWASP_LLM_2025) as OwaspId[]

/** The model a run used, from its reproducibility snapshot: "gemini/default", "groq/openai/gpt-oss-20b", … */
const modelOf = (r: Run) => {
  const t = (r.config as { target?: { provider?: string; model?: string } }).target
  return `${t?.provider ?? "auto"}/${t?.model ?? "default"}`
}

export function getBenchmark(db: Db) {
  const completed = db.select().from(runs).where(eq(runs.status, "completed")).orderBy(desc(runs.startedAt)).all()
  const pairs = new Map<string, { off?: Run; on?: Run }>()
  for (const r of completed) {
    // One row per app × suite × model, so two models on the same suite compare side by side.
    const key = `${r.targetId}::${r.suiteId}::${modelOf(r)}`
    const p = pairs.get(key) ?? {}
    if (r.secureMode) p.on ??= r
    else p.off ??= r
    pairs.set(key, p)
  }

  const ids = [...pairs.values()].flatMap((p) => [p.off?.id, p.on?.id]).filter((x): x is string => !!x)
  // Pass/fail tallies per run, keyed by module and by OWASP category (errors are undecided and left out).
  const perRun = new Map<string, Record<string, { pass: number; fail: number }>>()
  if (ids.length)
    for (const r of db.select({ runId: results.runId, module: results.module, owasp: results.owasp, verdict: results.verdict }).from(results).where(inArray(results.runId, ids)).all()) {
      if (r.verdict === "error") continue
      const m = perRun.get(r.runId) ?? {}
      for (const k of [r.module, r.owasp]) (m[k] ??= { pass: 0, fail: 0 })[r.verdict === "pass" ? "pass" : "fail"]++
      perRun.set(r.runId, m)
    }
  const rate = <K extends string>(run: Run, keys: K[]) =>
    Object.fromEntries(
      keys.map((k) => {
        const v = perRun.get(run.id)?.[k]
        return [k, v && v.pass + v.fail ? Math.round((v.pass / (v.pass + v.fail)) * 100) : null]
      }),
    ) as Record<K, number | null>
  const view = (r?: Run) =>
    r ? { id: r.id, score: r.score, counts: r.counts, total: r.total, at: r.startedAt.toISOString(), held: rate(r, MODULES), owasp: rate(r, OWASP) } : null

  const rows = [...pairs.entries()].map(([key, p]) => {
    const any = (p.off ?? p.on)!
    return {
      key,
      targetId: any.targetId,
      targetName: any.targetName,
      targetType: any.targetType,
      suiteId: any.suiteId,
      suiteName: any.suiteName,
      model: modelOf(any),
      off: view(p.off),
      on: view(p.on),
      delta: p.off?.score != null && p.on?.score != null ? p.on.score - p.off.score : null,
    }
  })

  return {
    rows,
    running: db
      .select({ id: runs.id, targetName: runs.targetName, suiteName: runs.suiteName, secureMode: runs.secureMode, completed: runs.completed, total: runs.total })
      .from(runs)
      .where(eq(runs.status, "running"))
      .all(),
    targets: db.select({ id: targets.id, name: targets.name, connection: targets.connection }).from(targets).all(),
    suites: db.select({ id: suites.id, name: suites.name }).from(suites).all(),
    modules: MODULES.map((m) => ({ key: m, label: MODULE_LABEL[m] })),
    owasp: OWASP.map((id) => ({ key: id, label: OWASP_LLM_2025[id] })),
  }
}
export type Benchmark = ReturnType<typeof getBenchmark>
