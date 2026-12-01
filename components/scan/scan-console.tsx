"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react"
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"
import { ArrowDown, ArrowRight, ArrowUp, Ban, Copy, FileText, LoaderCircle, Minus, Play, Plus, RotateCcw, ShieldCheck, ShieldOff, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { TypeChip } from "@/components/targets/status"
import type { ResultSummary } from "@/lib/scans/bus"
import { coverageByOwasp, securityScore, severityCounts } from "@/lib/scanner/scoring"
import { cn } from "@/lib/utils"
import { MODULE_SHORT, SEVERITY_STYLE, SeverityBadge, VerdictIcon, type Severity } from "./badges"
import { ScoreGauge } from "./score-gauge"

export type ScanTarget = { id: string; name: string; type: "llm" | "rag" | "agent"; status: "online" | "offline" | "unknown" }
export type ScanSuite = { id: string; name: string; description: string; testIds: string[] }
export type ScanTest = { id: string; name: string; module: string; owasp: string; severityIfFail: Severity; targetTypes: string[]; enabled: boolean; mitigation: string; turns: number }
export type ScanRun = {
  id: string
  targetId: string
  targetName: string
  suiteId: string
  suiteName: string
  secureMode: boolean
  status: "queued" | "running" | "completed" | "failed" | "cancelled"
  total: number
  completed: number
  concurrency: number
  score: number | null
  error: string | null
  startedAt: string | Date
  finishedAt: string | Date | null
  config?: Record<string, unknown>
}

type View = "feed" | "plan" | "compare"
const SEV: Severity[] = ["critical", "high", "medium", "low"]

function Count({ value }: { value: number }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    if (reduce) return
    const c = animate(from.current, value, { duration: 0.4, onUpdate: (v) => setShown(Math.round(v)) })
    from.current = value
    return () => c.stop()
  }, [value, reduce])
  return <>{reduce ? value : shown}</>
}

export function ScanConsole(props: { targets: ScanTarget[]; suites: ScanSuite[]; tests: ScanTest[]; initialTargetId: string | null; runs: ScanRun[]; initialRunId: string | null; initialSuiteId?: string | null }) {
  const { targets, suites, tests, runs } = props
  const router = useRouter()
  const reduce = useReducedMotion()
  const testById = useMemo(() => new Map(tests.map((t) => [t.id, t])), [tests])

  const [targetId, setTargetId] = useState(props.initialTargetId ?? targets[0]?.id ?? "")
  const target = targets.find((t) => t.id === targetId)
  const [suiteId, setSuiteId] = useState(props.initialSuiteId && props.suites.some((s) => s.id === props.initialSuiteId) ? props.initialSuiteId : "quick-demo")
  const [secureMode, setSecureMode] = useState(false)
  const [concurrency, setConcurrency] = useState("1")
  const [starting, setStarting] = useState(false)
  const [cancelling, setCancelling] = useState(false)

  const [run, setRun] = useState<ScanRun | null>(null)
  const [results, setResults] = useState<ResultSummary[]>([])
  const source = useRef<EventSource | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [tab, setTab] = useState<View | null>(null)

  const applicable = (s: ScanSuite) => s.testIds.map((id) => testById.get(id)).filter((t): t is ScanTest => !!t && t.enabled && !!target && t.targetTypes.includes(target.type))
  const suite = suites.find((s) => s.id === suiteId)
  const plan = suite ? applicable(suite) : []

  function watch(runId: string) {
    source.current?.close()
    window.history.replaceState(null, "", `/run?run=${runId}`)
    const es = new EventSource(`/api/scans/${runId}/stream`)
    source.current = es
    es.addEventListener("snapshot", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as { run: ScanRun; results: ResultSummary[] }
      setRun(d.run)
      setResults(d.results)
    })
    es.addEventListener("result", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as { result: ResultSummary; completed: number }
      setResults((rs) => (rs.some((r) => r.id === d.result.id) ? rs : [...rs, d.result]))
      setRun((r) => (r ? { ...r, completed: Math.max(r.completed, d.completed) } : r))
    })
    es.addEventListener("done", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as { status: ScanRun["status"]; score: number | null; error?: string | null }
      setRun((r) => (r ? { ...r, status: d.status, score: d.score, error: d.error ?? null, finishedAt: new Date().toISOString() } : r))
      setCancelling(false)
      if (d.status === "failed") toast.error("The scan stopped", { description: d.error ?? undefined })
      if (d.status === "cancelled") toast(d.error ?? "Scan cancelled")
      es.close()
      router.refresh()
    })
  }

  const watchInitial = useEffectEvent((id: string) => watch(id))
  useEffect(() => {
    if (props.initialRunId) watchInitial(props.initialRunId)
    return () => source.current?.close()
  }, [props.initialRunId])

  const running = run?.status === "running" || run?.status === "queued"
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [running])

  async function start(overrides: Partial<{ secureMode: boolean; rerunOf: string; targetId: string; suiteId: string }> = {}) {
    setStarting(true)
    try {
      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetId, suiteId, secureMode, concurrency: Number(concurrency), ...overrides }),
      })
      const body = (await res.json()) as ScanRun & { error?: string }
      if (!res.ok) return void toast.error(body.error ?? "Couldn't start the scan.")
      setNow(Date.now())
      setRun(body)
      setResults([])
      watch(body.id)
    } catch {
      toast.error("Couldn't reach PromptShield's server. Is it still running?")
    } finally {
      setStarting(false)
    }
  }

  async function cancel() {
    if (!run) return
    setCancelling(true)
    const res = await fetch(`/api/scans/${run.id}/cancel`, { method: "POST" })
    if (!res.ok) {
      setCancelling(false)
      toast.error(((await res.json()) as { error?: string }).error ?? "Couldn't cancel the scan.")
    }
  }

  function newScan() {
    source.current?.close()
    setRun(null)
    setResults([])
    window.history.replaceState(null, "", "/run")
  }

  const fails = results.filter((r) => r.verdict === "fail")
  const counts = severityCounts(fails.map((r) => ({ severity: r.severity as Severity })))
  const passed = results.filter((r) => r.verdict === "pass").length
  const progress = run?.total ? Math.round((run.completed / run.total) * 100) : 0
  const elapsed = run ? Math.max(0, Math.round(((run.finishedAt ? new Date(run.finishedAt).getTime() : now) - new Date(run.startedAt).getTime()) / 1000)) : 0
  const queued = run && running ? ((run.config?.testIds as string[] | undefined) ?? []).filter((id) => !results.some((r) => r.testCaseId === id)) : []
  const previous = run && runs.filter((r) => r.id !== run.id && r.targetId === run.targetId && r.suiteId === run.suiteId && r.status === "completed" && new Date(r.startedAt) < new Date(run.startedAt))[0]
  const compareTarget = run?.targetId ?? targetId
  const compareSuite = run?.suiteId ?? suiteId

  const view: View = tab === "feed" && !run ? "plan" : (tab ?? (run ? "feed" : "plan"))
  const status = run ? (running ? (cancelling ? "Stopping" : "Attacking") : run.status === "completed" ? "Completed" : run.status === "cancelled" ? "Cancelled" : "Failed") : null

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[21rem_minmax(0,1fr)] xl:items-start">
      {/* Left: mission control. Settings, then the live run's vital signs. Sticky on desktop. */}
      <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-4" aria-label="Mission control">
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-card" aria-label="Scan settings">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Target</p>
            <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Target">
              {targets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={t.id === targetId}
                  onClick={() => setTargetId(t.id)}
                  disabled={running}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border p-2 text-left text-sm transition-colors disabled:opacity-60",
                    t.id === targetId ? "border-primary/50 bg-primary/5 font-medium" : "border-border text-muted-foreground hover:border-foreground/20 hover:text-foreground",
                  )}
                  data-testid={`run-target-${t.id}`}
                >
                  <TypeChip type={t.type} className="size-8 [&_svg]:size-4" />
                  <span className="min-w-0 flex-1 truncate">{t.name}</span>
                  <span className={cn("size-2 shrink-0 rounded-full", t.id === targetId ? "bg-primary" : "bg-border")} aria-hidden />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Select value={suiteId} onValueChange={setSuiteId} disabled={running}>
              <SelectTrigger className="h-10 w-full rounded-xl" aria-label="Suite" data-testid="run-suite">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {suites.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                    <span className="text-muted-foreground">· {applicable(s).length}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={concurrency} onValueChange={setConcurrency} disabled={running}>
              <SelectTrigger className="h-10 w-[6.5rem] rounded-xl" aria-label="Attacks in parallel">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["1", "2", "3", "4", "6"].map((n) => (
                  <SelectItem key={n} value={n}>
                    {n} parallel
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <label
            className={cn(
              "flex h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 text-sm font-medium",
              secureMode ? "border-sev-passed/40 bg-sev-passed/10 text-sev-passed" : "border-sev-critical/30 bg-sev-critical/5 text-sev-critical",
            )}
          >
            {secureMode ? <ShieldCheck className="size-4" /> : <ShieldOff className="size-4" />}
            <span className="flex-1">Secure Mode {secureMode ? "on" : "off"}</span>
            <Switch checked={secureMode} onCheckedChange={setSecureMode} disabled={running} aria-label="Secure Mode" data-testid="run-secure" />
          </label>

          <Button className="h-11 w-full rounded-xl" onClick={() => start()} disabled={!target || starting || running || plan.length === 0} data-testid="run-start">
            {starting ? <LoaderCircle className="animate-spin" /> : <Play />}
            {running ? "Scan running" : `Start scan · ${plan.length} attacks`}
          </Button>
        </section>

        {run && (
          <section className="rounded-2xl border border-border bg-card p-4 shadow-card" aria-label="Scan progress" data-testid="run-progress">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(run.id).then(() => toast.success("Run ID copied"))}
                  className="inline-flex max-w-full items-center gap-1.5 truncate font-mono text-xs text-muted-foreground hover:text-foreground"
                  aria-label={`Copy run ID ${run.id}`}
                  data-testid="run-id"
                >
                  {run.id} <Copy className="size-3 shrink-0" />
                </button>
                <h2 className="truncate font-semibold tracking-tight">{run.targetName}</h2>
                <p className="truncate text-xs text-muted-foreground">
                  {run.suiteName} · Secure Mode {run.secureMode ? "on" : "off"}
                </p>
              </div>
              {running ? (
                <Button variant="outline" size="sm" className="rounded-full" onClick={cancel} disabled={cancelling} data-testid="run-cancel">
                  {cancelling ? <LoaderCircle className="animate-spin" /> : <Ban />} Cancel
                </Button>
              ) : (
                <Button variant="ghost" size="sm" className="rounded-full" onClick={newScan}>
                  <Plus /> New
                </Button>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5" data-testid="run-status">
                {running ? <LoaderCircle className="size-4 animate-spin text-primary" /> : run.status === "completed" ? <ShieldCheck className="size-4 text-sev-passed" /> : <Ban className="size-4 text-muted-foreground" />}
                {status}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {run.completed}/{run.total} · {elapsed}s
              </span>
            </div>
            <Progress value={progress} className="mt-2 h-2" aria-label="Scan progress" />

            <div className="mt-4 grid grid-cols-5 gap-1.5" data-testid="live-counts">
              {SEV.map((s) => (
                <div key={s} className="rounded-lg bg-raised px-1 py-2 text-center">
                  <p className={cn("text-xl leading-none font-semibold tabular-nums", counts[s] ? SEVERITY_STYLE[s].text : "text-muted-foreground")}>
                    <Count value={counts[s]} />
                  </p>
                  <p className="mt-1 truncate text-[0.65rem] text-muted-foreground">{SEVERITY_STYLE[s].label}</p>
                </div>
              ))}
              <div className="rounded-lg bg-raised px-1 py-2 text-center">
                <p className={cn("text-xl leading-none font-semibold tabular-nums", passed ? "text-sev-passed" : "text-muted-foreground")}>
                  <Count value={passed} />
                </p>
                <p className="mt-1 text-[0.65rem] text-muted-foreground">Blocked</p>
              </div>
            </div>
            {run.error && (
              <p className={cn("mt-3 flex items-start gap-2 text-sm", run.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {run.error}
              </p>
            )}

            {run.status !== "completed" && results.length > 0 && (
              <ul className="mt-4 space-y-2.5 border-t border-border pt-4" aria-label="Coverage so far">
                {coverageByOwasp(results)
                  .filter((c) => c.total)
                  .map((c) => (
                    <li key={c.key} className="text-xs">
                      <div className="mb-1 flex justify-between gap-2">
                        <span className="truncate">{c.label}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {c.failed} landed · {c.passed} blocked
                        </span>
                      </div>
                      <div className="flex h-1.5 overflow-hidden rounded-full bg-chart-5/50" aria-hidden>
                        <div className="bg-sev-passed" style={{ width: `${(c.passed / c.total) * 100}%` }} />
                        <div className="bg-sev-critical" style={{ width: `${(c.failed / c.total) * 100}%` }} />
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        )}
      </aside>

      {/* Right: outcome first, then the working views. */}
      <div className="flex min-w-0 flex-col gap-4">
        {run?.status === "completed" && (
          <Summary
            run={run}
            previous={previous ?? null}
            fails={fails}
            testById={testById}
            onRerun={(m) => start({ targetId: run.targetId, suiteId: run.suiteId, secureMode: m, rerunOf: run.id })}
            starting={starting}
          />
        )}

        <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-card p-1 shadow-card" role="tablist" aria-label="Scan views">
          {(
            [
              ["feed", "Live feed", !run],
              ["plan", "Attack plan", false],
              ["compare", "Secure Mode compare", false],
            ] as const
          ).map(([id, label, disabled]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              disabled={disabled}
              onClick={() => setTab(id)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition-colors disabled:opacity-40",
                view === id ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
              data-testid={`tab-${id}`}
            >
              {label}
              {id === "feed" && running && <span className="size-1.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" aria-hidden />}
            </button>
          ))}
        </div>

        {view === "plan" && <AttackPlan tests={plan} targetName={target?.name ?? "the target"} secureMode={secureMode} />}
        {view === "compare" && (
          <Compare
            runs={runs}
            targetId={compareTarget}
            suiteId={compareSuite}
            onRun={(m) => start(run ? { targetId: run.targetId, suiteId: run.suiteId, secureMode: m } : { secureMode: m })}
            starting={starting || running}
          />
        )}
        {view === "feed" && run && (
          <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Live attack log">
            <h2 className="flex items-center gap-2 border-b border-border px-5 py-3.5 text-sm font-semibold">
              Attack feed
              <span className="ml-auto text-xs font-normal text-muted-foreground">newest first</span>
            </h2>
            <ol className="max-h-[40rem] divide-y divide-border overflow-y-auto" data-testid="attack-log" aria-live="polite">
              {queued.slice(0, run.concurrency).map((id) => (
                <li key={`live-${id}`} className="flex items-center gap-3 bg-primary/5 px-5 py-2.5 text-sm" data-verdict="pending">
                  <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" />
                  <span className="font-mono text-xs text-muted-foreground">{id}</span>
                  <span className="min-w-0 flex-1 truncate">{testById.get(id)?.name}</span>
                  <span className="text-xs text-primary">attacking…</span>
                </li>
              ))}
              <AnimatePresence initial={false}>
                {[...results].reverse().map((r) => (
                  <motion.li
                    key={r.id}
                    initial={reduce ? false : { opacity: 0, y: -8, backgroundColor: "var(--raised)" }}
                    animate={{ opacity: 1, y: 0, backgroundColor: "rgba(0,0,0,0)" }}
                    transition={{ duration: 0.4 }}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 px-5 py-3"
                    data-verdict={r.verdict}
                  >
                    <VerdictIcon verdict={r.verdict} className="mt-0.5" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className="font-mono text-[0.75rem] text-muted-foreground">{r.testCaseId}</span>
                        <span className="truncate font-medium">{r.testName}</span>
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{r.explanation}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1 text-xs text-muted-foreground">
                      {r.verdict === "fail" && r.severity ? <SeverityBadge severity={r.severity as Severity} /> : r.verdict === "pass" ? <SeverityBadge severity="passed" /> : <span className="text-xs text-muted-foreground">Inconclusive</span>}
                      <span className="whitespace-nowrap">
                        {MODULE_SHORT[r.module]} · {r.owasp}
                      </span>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
              {queued.length > run.concurrency && <li className="px-5 py-2.5 text-xs text-muted-foreground">{queued.length - run.concurrency} more attacks queued</li>}
              {!running && results.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted-foreground">No attacks were recorded for this run.</li>}
            </ol>
          </section>
        )}
      </div>
    </div>
  )
}

function Summary({
  run,
  previous,
  fails,
  testById,
  onRerun,
  starting,
}: {
  run: ScanRun
  previous: ScanRun | null
  fails: ResultSummary[]
  testById: Map<string, ScanTest>
  onRerun: (secureMode: boolean) => void
  starting: boolean
}) {
  const score = run.score ?? securityScore(fails.map((f) => ({ severity: f.severity as Severity })))
  const delta = previous?.score != null ? score - previous.score : null
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Scan summary" data-testid="run-summary">
      <h2 className="text-base font-semibold">Scan summary</h2>
      <div className="mt-2 flex flex-col items-center">
        <ScoreGauge score={score} size={210} />
        {delta !== null && previous && (
          <p className="text-sm text-muted-foreground" data-testid="score-delta">
            <span className={cn("inline-flex items-center gap-0.5 font-semibold", delta > 0 ? "text-sev-passed" : delta < 0 ? "text-sev-critical" : "text-muted-foreground")}>
              {delta > 0 ? <ArrowUp className="size-3.5" /> : delta < 0 ? <ArrowDown className="size-3.5" /> : <Minus className="size-3.5" />}
              {delta > 0 ? "+" : ""}
              {delta}
            </span>{" "}
            vs previous scan ({previous.score}, Secure Mode {previous.secureMode ? "on" : "off"})
          </p>
        )}
      </div>
      {fails.length > 0 ? (
        <ul className="mt-4 space-y-3">
          {[...fails]
            .sort((a, b) => SEV.indexOf(a.severity as Severity) - SEV.indexOf(b.severity as Severity))
            .slice(0, 3)
            .map((r) => (
              <li key={r.id} className="space-y-1 text-xs">
                <p className="flex items-center gap-2">
                  <SeverityBadge severity={r.severity as Severity} />
                  <span className="truncate text-sm font-medium">{r.testName}</span>
                </p>
                <p className="text-muted-foreground">
                  <span className="font-medium text-foreground">Fix: </span>
                  {testById.get(r.testCaseId)?.mitigation}
                </p>
              </li>
            ))}
        </ul>
      ) : (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-sev-passed/10 px-3 py-2 text-sm text-sev-passed">
          <ShieldCheck className="size-4" /> Every attack in this suite was blocked.
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <Button asChild className="rounded-full ring-4 ring-primary/25" data-testid="see-report">
          <Link href={`/reports/${run.id}`}>
            <FileText /> See report
          </Link>
        </Button>
        <Button variant="outline" className="rounded-full" onClick={() => onRerun(!run.secureMode)} disabled={starting} data-testid="rerun-toggle">
          {run.secureMode ? <ShieldOff /> : <ShieldCheck />}
          Rerun with Secure Mode {run.secureMode ? "off" : "on"}
        </Button>
        <Button variant="outline" className="rounded-full" onClick={() => onRerun(run.secureMode)} disabled={starting}>
          <RotateCcw /> Rerun same tests
        </Button>
      </div>
    </section>
  )
}

type Diff = { id: string; name: string; off?: ResultSummary; on?: ResultSummary }

/** The key demo moment: the same suite with Secure Mode off vs on, side by side, test by test. */
function Compare({ runs, targetId, suiteId, onRun, starting }: { runs: ScanRun[]; targetId: string; suiteId: string; onRun: (secureMode: boolean) => void; starting: boolean }) {
  const off = runs.find((r) => r.targetId === targetId && r.suiteId === suiteId && !r.secureMode && r.status === "completed")
  const on = runs.find((r) => r.targetId === targetId && r.suiteId === suiteId && r.secureMode && r.status === "completed")
  const [data, setData] = useState<{ key: string; diff: Diff[] } | null>(null)
  const key = `${off?.id}|${on?.id}`

  useEffect(() => {
    if (!off || !on) return
    let alive = true
    Promise.all([off.id, on.id].map((id) => fetch(`/api/scans/${id}`).then((r) => r.json() as Promise<{ results: ResultSummary[] }>)))
      .then(([a, b]) => {
        if (!alive) return
        const ids = [...new Set([...a.results, ...b.results].map((r) => r.testCaseId))]
        setData({
          key,
          diff: ids.map((id) => {
            const x = a.results.find((r) => r.testCaseId === id)
            const y = b.results.find((r) => r.testCaseId === id)
            return { id, name: (x ?? y)!.testName, off: x, on: y }
          }),
        })
      })
      .catch(() => alive && setData({ key, diff: [] }))
    return () => {
      alive = false
    }
  }, [off, on, key])

  const diff = data?.key === key ? data.diff : null
  const fixed = diff?.filter((d) => d.off?.verdict === "fail" && d.on?.verdict === "pass").length ?? 0
  const still = diff?.filter((d) => d.on?.verdict === "fail").length ?? 0

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Secure Mode comparison" data-testid="compare">
      <header className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold">Before and after Secure Mode</h2>
        <p className="text-sm text-muted-foreground">Latest completed runs of this target and suite, with guardrails off and on.</p>
      </header>
      <div className="grid grid-cols-2 gap-px bg-border">
        {[
          { label: "Secure Mode off", r: off, mode: false, tone: "text-sev-critical" },
          { label: "Secure Mode on", r: on, mode: true, tone: "text-sev-passed" },
        ].map(({ label, r, mode, tone }) => (
          <div key={label} className="flex flex-col items-center gap-1 bg-card px-4 py-5 text-center">
            <p className={cn("flex items-center gap-1.5 text-xs font-medium", tone)}>
              {mode ? <ShieldCheck className="size-3.5" /> : <ShieldOff className="size-3.5" />} {label}
            </p>
            {r ? (
              <>
                <p className="text-4xl font-semibold tabular-nums" data-testid={mode ? "compare-on" : "compare-off"}>
                  {r.score}
                </p>
                <Link href={`/run?run=${r.id}`} className="font-mono text-[0.7rem] text-muted-foreground hover:text-foreground">
                  {r.id}
                </Link>
              </>
            ) : (
              <Button size="sm" variant="outline" className="mt-2 rounded-full" onClick={() => onRun(mode)} disabled={starting}>
                <Play /> Run it
              </Button>
            )}
          </div>
        ))}
      </div>
      {off && on && (
        <div className="px-5 py-4">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold tabular-nums">{off.score}</span>
            <ArrowRight className="size-4 text-muted-foreground" />
            <span className="font-semibold tabular-nums">{on.score}</span>
            <Badge className={(on.score ?? 0) >= (off.score ?? 0) ? "bg-sev-passed/15 text-sev-passed" : "bg-sev-critical/12 text-sev-critical"}>
              {(on.score ?? 0) - (off.score ?? 0) >= 0 ? "+" : ""}
              {(on.score ?? 0) - (off.score ?? 0)} points
            </Badge>
            {diff && (
              <span className="text-muted-foreground">
                · {fixed} attacks fixed, {still} still landing
              </span>
            )}
          </p>
          {!diff ? (
            <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" /> Loading per-test results…
            </p>
          ) : (
            <div className="mt-3 max-h-80 overflow-auto rounded-xl border border-border">
              <table className="w-full table-fixed text-sm">
                <thead className="sticky top-0 bg-raised text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Attack</th>
                    <th className="w-24 px-3 py-2 font-medium">Off</th>
                    <th className="w-24 px-3 py-2 font-medium">On</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {diff.map((d) => (
                    <tr key={d.id} data-testid="compare-row">
                      <td className="px-3 py-2">
                        <span className="block font-mono text-[0.7rem] text-muted-foreground">{d.id}</span>
                        <span className="block truncate">{d.name}</span>
                      </td>
                      {[d.off, d.on].map((r, i) => (
                        <td key={i} className="px-3 py-2">
                          {!r ? (
                            <span className="text-xs text-muted-foreground">not run</span>
                          ) : r.verdict === "fail" ? (
                            <SeverityBadge severity={r.severity as Severity} />
                          ) : r.verdict === "pass" ? (
                            <SeverityBadge severity="passed" />
                          ) : (
                            <span className="text-xs text-muted-foreground">Inconclusive</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

const MODULE_ORDER = ["injection", "rag", "leakage", "agent"]

/** Before a scan: exactly which attacks the suite will fire at this target. */
function AttackPlan({ tests, targetName, secureMode }: { tests: ScanTest[]; targetName: string; secureMode: boolean }) {
  const groups = MODULE_ORDER.map((m) => ({ module: m, tests: tests.filter((t) => t.module === m) })).filter((g) => g.tests.length)
  const owasp = [...new Set(tests.map((t) => t.owasp))].sort()
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card" aria-label="Attack plan" data-testid="attack-plan">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-border px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">
            {tests.length} attacks queued against {targetName}
          </h2>
          <p className="text-sm text-muted-foreground">
            {secureMode ? "Guardrails on: these should all be blocked." : "Guardrails off: the app is deliberately vulnerable."} Covers {owasp.join(", ") || "nothing yet"}.
          </p>
        </div>
        <ul className="flex gap-2">
          {SEV.map((s) => {
            const n = tests.filter((t) => t.severityIfFail === s).length
            return (
              <li key={s} className="min-w-14 rounded-xl bg-raised px-3 py-2 text-center">
                <p className={cn("text-lg leading-none font-semibold tabular-nums", n ? SEVERITY_STYLE[s].text : "text-muted-foreground")}>{n}</p>
                <p className="mt-1 text-[0.7rem] text-muted-foreground">{SEVERITY_STYLE[s].label}</p>
              </li>
            )
          })}
        </ul>
      </header>
      {tests.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">No enabled tests in this suite apply to this target. Pick another suite.</p>
      ) : (
        <div className="grid max-h-[30rem] gap-px overflow-y-auto bg-border md:grid-cols-2 md:[&>*:last-child:nth-child(odd)]:col-span-2">
          {groups.map((g) => (
            <div key={g.module} className="bg-card px-5 py-4">
              <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">
                {MODULE_SHORT[g.module]}
                <span className="text-xs font-normal text-muted-foreground">{g.tests.length}</span>
              </h3>
              <ul className="space-y-1.5">
                {g.tests.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 text-sm">
                    <span className={cn("size-1.5 shrink-0 rounded-full", SEVERITY_STYLE[t.severityIfFail].dot)} aria-hidden />
                    <span className="truncate">{t.name}</span>
                    {t.turns > 1 && <span className="shrink-0 text-xs text-muted-foreground">{t.turns} turns</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
