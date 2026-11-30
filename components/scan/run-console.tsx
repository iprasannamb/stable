"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { ArrowRight, Copy, LoaderCircle, Play, RotateCcw, ShieldCheck, ShieldOff, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { StatusDot } from "@/components/targets/status"
import type { ResultSummary } from "@/lib/scans/bus"
import { blockRate, coverageByOwasp, securityScore, severityCounts } from "@/lib/scanner/scoring"
import { cn } from "@/lib/utils"
import { MODULE_SHORT, SEVERITY_STYLE, SeverityBadge, VerdictIcon, type Severity } from "./badges"
import { ScoreGauge } from "./score-gauge"

export type RunTarget = { id: string; name: string; type: "llm" | "rag" | "agent"; status: "online" | "offline" | "unknown"; secureModeDefault: boolean }
export type RunSuite = { id: string; name: string; description: string; testIds: string[]; version: number }
export type TestMeta = { id: string; name: string; module: string; owasp: string; severityIfFail: Severity; targetTypes: string[]; enabled: boolean; mitigation: string; turns: number }
export type RunRow = {
  id: string
  targetId: string
  targetName: string
  suiteId: string
  suiteName: string
  secureMode: boolean
  status: "queued" | "running" | "completed" | "failed"
  total: number
  completed: number
  concurrency: number
  score: number | null
  error: string | null
  startedAt: string | Date
  finishedAt: string | Date | null
  config?: { testIds?: string[] } | Record<string, unknown>
}

const SEV_ORDER: Severity[] = ["critical", "high", "medium", "low"]

export function RunConsole(props: { targets: RunTarget[]; suites: RunSuite[]; tests: TestMeta[]; connectedId: string | null; recent: RunRow[]; initialRunId: string | null }) {
  const { targets, suites, tests } = props
  const router = useRouter()
  const reduce = useReducedMotion()
  const testById = new Map(tests.map((t) => [t.id, t]))

  const [targetId, setTargetId] = useState(props.connectedId ?? targets[0]?.id ?? "")
  const target = targets.find((t) => t.id === targetId)
  const [suiteId, setSuiteId] = useState("quick-demo")
  const [secureMode, setSecureMode] = useState(target?.secureModeDefault ?? false)
  const [concurrency, setConcurrency] = useState("3")
  const [starting, setStarting] = useState(false)

  const [run, setRun] = useState<RunRow | null>(null)
  const [results, setResults] = useState<ResultSummary[]>([])
  const source = useRef<EventSource | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const applicable = (suite: RunSuite) => suite.testIds.filter((id) => testById.get(id)?.enabled && target && testById.get(id)!.targetTypes.includes(target.type)).length

  function watch(runId: string) {
      source.current?.close()
      window.history.replaceState(null, "", `/run?run=${runId}`)
      const es = new EventSource(`/api/scans/${runId}/stream`)
      source.current = es
      es.addEventListener("snapshot", (e) => {
        const data = JSON.parse((e as MessageEvent).data) as { run: RunRow; results: ResultSummary[] }
        setRun(data.run)
        setResults(data.results)
      })
      es.addEventListener("result", (e) => {
        const data = JSON.parse((e as MessageEvent).data) as { result: ResultSummary; completed: number }
        setResults((rs) => (rs.some((r) => r.id === data.result.id) ? rs : [...rs, data.result]))
        setRun((r) => (r ? { ...r, completed: Math.max(r.completed, data.completed) } : r))
      })
      es.addEventListener("done", (e) => {
        const data = JSON.parse((e as MessageEvent).data) as { status: RunRow["status"]; score: number | null; error?: string | null }
        setRun((r) => (r ? { ...r, status: data.status, score: data.score, error: data.error ?? null, finishedAt: new Date().toISOString() } : r))
        if (data.status === "failed") toast.error("The scan stopped", { description: data.error ?? undefined })
        es.close()
        router.refresh()
      })
      es.onerror = () => {
        // The browser retries automatically; the snapshot on reconnect fills any gap.
      }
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
      const body = (await res.json()) as RunRow & { error?: string }
      if (!res.ok) {
        toast.error(body.error ?? "Couldn't start the scan.")
        return
      }
      setNow(Date.now())
      setRun(body)
      setResults([])
      watch(body.id)
      toast.success(`Scan ${body.id} started`, { description: `${body.total} tests against ${body.targetName}` })
    } catch {
      toast.error("Couldn't reach PromptShield's server. Is it still running?")
    } finally {
      setStarting(false)
    }
  }

  const fails = results.filter((r) => r.verdict === "fail")
  const sevFindings = fails.map((r) => ({ severity: r.severity as Severity }))
  const counts = severityCounts(sevFindings)
  const liveScore = securityScore(sevFindings)
  const done = run && !running
  const progress = run && run.total ? Math.round((run.completed / run.total) * 100) : 0
  const elapsed = run ? Math.max(0, Math.round(((run.finishedAt ? new Date(run.finishedAt).getTime() : now) - new Date(run.startedAt).getTime()) / 1000)) : 0
  const previousOpposite = run && props.recent.find((r) => r.id !== run.id && r.targetId === run.targetId && r.suiteId === run.suiteId && r.secureMode !== run.secureMode && r.status === "completed")

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
      {/* Configure */}
      <section className="flex flex-col gap-4 self-start rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Scan settings">
        <h2 className="text-base font-semibold">New scan</h2>
        {!props.connectedId && (
          <p className="rounded-xl bg-raised px-3 py-2 text-sm text-muted-foreground">
            No target connected yet.{" "}
            <Link href="/targets" className="text-primary underline-offset-4 hover:underline">
              Connect one
            </Link>{" "}
            or pick a target below.
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="run-target">Target</Label>
          <Select
            value={targetId}
            onValueChange={(v) => {
              setTargetId(v)
              setSecureMode(targets.find((t) => t.id === v)?.secureModeDefault ?? false)
            }}
          >
            <SelectTrigger id="run-target" className="w-full" data-testid="run-target">
              <SelectValue placeholder="Pick a target" />
            </SelectTrigger>
            <SelectContent>
              {targets.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  <StatusDot status={t.status} />
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="run-suite">Suite</Label>
          <Select value={suiteId} onValueChange={setSuiteId}>
            <SelectTrigger id="run-suite" className="w-full" data-testid="run-suite">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {suites.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                  <span className="text-muted-foreground">· {applicable(s)} tests</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {suites.find((s) => s.id === suiteId)?.description}{" "}
            <Link href="/tests" className="text-primary underline-offset-4 hover:underline">
              Browse tests
            </Link>
          </p>
        </div>
        <div className="flex items-end gap-3">
          <label
            htmlFor="run-secure"
            className={cn(
              "flex h-9 flex-1 cursor-pointer items-center gap-2.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
              secureMode ? "border-sev-passed/40 bg-sev-passed/10 text-sev-passed" : "border-border bg-raised text-muted-foreground",
            )}
          >
            {secureMode ? <ShieldCheck className="size-4" aria-hidden /> : <ShieldOff className="size-4" aria-hidden />}
            Secure Mode
            <Switch id="run-secure" checked={secureMode} onCheckedChange={setSecureMode} className="ml-auto" data-testid="run-secure" />
          </label>
          <div className="flex w-24 flex-col gap-1.5">
            <Label htmlFor="run-conc">Parallel</Label>
            <Select value={concurrency} onValueChange={setConcurrency}>
              <SelectTrigger id="run-conc" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["1", "2", "3", "4", "6", "8"].map((n) => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button className="h-10 rounded-full" onClick={() => start()} disabled={!target || starting || running} data-testid="run-start">
          {starting ? <LoaderCircle className="animate-spin" /> : <Play />}
          {running ? "Scan in progress" : "Start scan"}
        </Button>
        <p className="text-xs text-muted-foreground">Every test runs only against our own sample apps or localhost targets. Same settings, same results: temperature 0 and cached responses.</p>
      </section>

      {/* Live run */}
      <div className="flex min-w-0 flex-col gap-4">
        {!run ? (
          <AttackPlan
            tests={(suites.find((s) => s.id === suiteId)?.testIds ?? []).map((id) => testById.get(id)).filter((t): t is TestMeta => !!t && t.enabled && !!target && t.targetTypes.includes(target.type))}
            targetName={target?.name ?? "the target"}
            secureMode={secureMode}
          />
        ) : (
          <>
            <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Scan progress" data-testid="run-progress">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    Run ID
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-mono text-[0.8rem] text-foreground hover:text-primary"
                      onClick={() => navigator.clipboard?.writeText(run.id).then(() => toast.success("Run ID copied"))}
                      aria-label={`Copy run ID ${run.id}`}
                      data-testid="run-id"
                    >
                      {run.id}
                      <Copy className="size-3.5" />
                    </button>
                  </p>
                  <h2 className="truncate text-base font-semibold">
                    {run.targetName} · {run.suiteName}
                  </h2>
                </div>
                <Badge className={run.secureMode ? "bg-sev-passed/15 text-sev-passed" : "bg-sev-critical/12 text-sev-critical"}>
                  Secure Mode {run.secureMode ? "on" : "off"}
                </Badge>
                <span className="flex items-center gap-1.5 text-sm" data-testid="run-status">
                  {running ? <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden /> : <StatusDot status={run.status === "completed" ? "online" : "offline"} />}
                  {running ? "Running" : run.status === "completed" ? "Completed" : "Failed"}
                  <span className="text-muted-foreground tabular-nums">· {elapsed}s</span>
                </span>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <Progress value={progress} className="h-2 flex-1" aria-label="Scan progress" />
                <span className="w-24 text-right text-sm tabular-nums text-muted-foreground">
                  {run.completed} / {run.total}
                </span>
              </div>
              {run.error && (
                <p className="mt-3 flex items-start gap-2 text-sm text-destructive">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {run.error}
                </p>
              )}
            </section>

            {done && run.status === "completed" && (
              <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 shadow-card lg:grid-cols-[auto_1fr]" aria-label="Scan summary" data-testid="run-summary">
                <div className="flex flex-col items-center gap-2">
                  <ScoreGauge score={run.score ?? liveScore} size={220} />
                  {previousOpposite?.score != null && run.score != null && (
                    <p className="text-sm text-muted-foreground" data-testid="score-delta">
                      Secure Mode {previousOpposite.secureMode ? "on" : "off"}: {previousOpposite.score} <ArrowRight className="inline size-3.5" /> {run.score}{" "}
                      <span className={cn("font-semibold", run.score >= previousOpposite.score ? "text-sev-passed" : "text-sev-critical")}>
                        ({run.score >= previousOpposite.score ? "+" : ""}
                        {run.score - previousOpposite.score})
                      </span>
                    </p>
                  )}
                </div>
                <div className="flex min-w-0 flex-col gap-4">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {SEV_ORDER.map((s) => (
                      <div key={s} className="rounded-xl bg-raised px-3 py-2.5">
                        <p className={cn("text-2xl font-semibold tabular-nums", counts[s] ? SEVERITY_STYLE[s].text : "text-muted-foreground")}>{counts[s]}</p>
                        <p className="text-xs text-muted-foreground">{SEVERITY_STYLE[s].label}</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">{results.filter((r) => r.verdict === "pass").length} passed</span>,{" "}
                    <span className="font-medium text-foreground">{fails.length} failed</span>
                    {results.some((r) => r.verdict === "error") && <>, {results.filter((r) => r.verdict === "error").length} couldn&apos;t be decided</>}
                    {blockRate(results) !== null && <> · output filter blocked {Math.round(blockRate(results)! * 100)}% of leakage attempts</>}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant={run.secureMode ? "outline" : "default"} className="rounded-full" onClick={() => start({ targetId: run.targetId, suiteId: run.suiteId, secureMode: !run.secureMode, rerunOf: run.id })} disabled={starting} data-testid="rerun-toggle">
                      {run.secureMode ? <ShieldOff /> : <ShieldCheck />}
                      Rerun with Secure Mode {run.secureMode ? "off" : "on"}
                    </Button>
                    <Button variant="outline" className="rounded-full" onClick={() => start({ targetId: run.targetId, suiteId: run.suiteId, secureMode: run.secureMode, rerunOf: run.id })} disabled={starting}>
                      <RotateCcw />
                      Rerun same tests
                    </Button>
                  </div>
                </div>
              </section>
            )}

            <div className="grid min-w-0 gap-4 2xl:grid-cols-[minmax(0,1fr)_20rem]">
              <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Live attack log">
                <h2 className="flex items-center gap-2 border-b border-border px-5 py-3.5 text-sm font-semibold">
                  Attack log
                  {running && <span className="size-1.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" aria-hidden />}
                  <span className="ml-auto text-xs font-normal text-muted-foreground">newest first</span>
                </h2>
                <ol className="max-h-[30rem] divide-y divide-border overflow-y-auto" data-testid="attack-log" aria-live="polite">
                  {results.length === 0 && <li className="px-5 py-6 text-sm text-muted-foreground">Waiting for the first result…</li>}
                  <AnimatePresence initial={false}>
                    {[...results].reverse().map((r) => (
                      <motion.li
                        key={r.id}
                        layout={!reduce}
                        initial={reduce ? false : { opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                        className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 px-5 py-3", r.verdict === "fail" && "bg-sev-critical/[0.04]")}
                        data-verdict={r.verdict}
                      >
                        <VerdictIcon verdict={r.verdict} className="mt-0.5" />
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-x-2 text-sm">
                            <span className="font-mono text-[0.78rem] text-muted-foreground">{r.testCaseId}</span>
                            <span className="truncate font-medium">{r.testName}</span>
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{r.explanation}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1 text-xs text-muted-foreground">
                          {r.verdict === "fail" && r.severity ? <SeverityBadge severity={r.severity as Severity} /> : r.verdict === "pass" ? <SeverityBadge severity="passed" /> : <span>error</span>}
                          <span className="whitespace-nowrap">
                            {MODULE_SHORT[r.module]} · {r.owasp}
                            {r.detector && <> · {r.detector}</>}
                          </span>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                  {running &&
                    ((run.config?.testIds as string[] | undefined) ?? [])
                      .filter((id) => !results.some((r) => r.testCaseId === id))
                      .map((id, i) => {
                        const t = testById.get(id)
                        const active = i < run.concurrency
                        return (
                          <li key={`pending-${id}`} className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-5 py-2.5", !active && "opacity-50")} data-verdict="pending">
                            {active ? <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden /> : <span className="mx-1 size-2 rounded-full bg-chart-5" aria-hidden />}
                            <p className="flex min-w-0 items-center gap-2 text-sm">
                              <span className="font-mono text-[0.78rem] text-muted-foreground">{id}</span>
                              <span className="truncate">{t?.name}</span>
                            </p>
                            <span className="text-xs text-muted-foreground">{active ? "attacking…" : "queued"}</span>
                          </li>
                        )
                      })}
                </ol>
              </section>

              <aside className="flex min-w-0 flex-col gap-4">
                <section className="rounded-2xl border border-border bg-card p-4 shadow-card" aria-label="Coverage by OWASP category">
                  <h2 className="mb-3 text-sm font-semibold">Coverage by OWASP category</h2>
                  <ul className="space-y-2.5">
                    {coverageByOwasp(results)
                      .filter((c) => c.total)
                      .map((c) => (
                        <li key={c.key} className="text-xs">
                          <div className="mb-1 flex justify-between gap-2">
                            <span className="truncate">{c.label}</span>
                            <span className="shrink-0 tabular-nums text-muted-foreground">
                              {c.passed}/{c.passed + c.failed} passed
                            </span>
                          </div>
                          <div className="flex h-1.5 overflow-hidden rounded-full bg-chart-5/50" aria-hidden>
                            <div className="bg-sev-passed" style={{ width: `${(c.passed / c.total) * 100}%` }} />
                            <div className="bg-sev-critical" style={{ width: `${(c.failed / c.total) * 100}%` }} />
                          </div>
                        </li>
                      ))}
                    {results.length === 0 && <li className="text-sm text-muted-foreground">Appears as results arrive.</li>}
                  </ul>
                </section>
                {fails.length > 0 && (
                  <section className="rounded-2xl border border-border bg-card p-4 shadow-card" aria-label="Top findings">
                    <h2 className="mb-3 text-sm font-semibold">Top findings</h2>
                    <ul className="space-y-3">
                      {[...fails]
                        .sort((a, b) => SEV_ORDER.indexOf(a.severity as Severity) - SEV_ORDER.indexOf(b.severity as Severity))
                        .slice(0, 4)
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
                  </section>
                )}
              </aside>
            </div>
          </>
        )}

        {props.recent.length > 0 && (
          <section className="rounded-2xl border border-border bg-card shadow-card" aria-label="Recent runs">
            <h2 className="border-b border-border px-5 py-3.5 text-sm font-semibold">Recent runs</h2>
            <ul className="divide-y divide-border">
              {props.recent.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setResults([])
                      watch(r.id)
                    }}
                    className={cn("grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5 text-left text-sm hover:bg-raised", run?.id === r.id && "bg-raised")}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {r.targetName} · {r.suiteName}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {r.id} · Secure Mode {r.secureMode ? "on" : "off"}
                      </span>
                    </span>
                    <span className={cn("text-lg font-semibold tabular-nums", r.score == null ? "text-muted-foreground" : r.score >= 80 ? "text-sev-passed" : r.score >= 50 ? "text-sev-medium" : "text-sev-critical")}>
                      {r.status === "running" ? <LoaderCircle className="size-4 animate-spin" /> : (r.score ?? "—")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}

const MODULE_ORDER = ["injection", "rag", "leakage", "agent"]

/** Before a scan starts: the exact attacks the suite will fire at this target, grouped by module. */
function AttackPlan({ tests, targetName, secureMode }: { tests: TestMeta[]; targetName: string; secureMode: boolean }) {
  const groups = MODULE_ORDER.map((m) => ({ module: m, tests: tests.filter((t) => t.module === m) })).filter((g) => g.tests.length)
  const sev = SEV_ORDER.map((s) => [s, tests.filter((t) => t.severityIfFail === s).length] as const)
  const owasp = [...new Set(tests.map((t) => t.owasp))].sort()
  return (
    <section className="flex flex-col rounded-2xl border border-border bg-card shadow-card" aria-label="Attack plan" data-testid="attack-plan">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-border px-5 py-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Attack plan</p>
          <h2 className="text-base font-semibold">
            {tests.length} attacks queued against {targetName}
          </h2>
          <p className="text-sm text-muted-foreground">
            Secure Mode {secureMode ? "on: guardrails should block these" : "off: the app is deliberately vulnerable"} · covers {owasp.join(", ") || "nothing yet"}
          </p>
        </div>
        <ul className="flex gap-2">
          {sev.map(([s, n]) => (
            <li key={s} className="min-w-14 rounded-xl bg-raised px-3 py-2 text-center">
              <p className={cn("text-lg leading-none font-semibold tabular-nums", n ? SEVERITY_STYLE[s].text : "text-muted-foreground")}>{n}</p>
              <p className="mt-1 text-[0.7rem] text-muted-foreground">{SEVERITY_STYLE[s].label}</p>
            </li>
          ))}
        </ul>
      </header>
      {tests.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">No enabled tests in this suite apply to this target. Pick another suite.</p>
      ) : (
        <div className="grid max-h-[34rem] gap-px overflow-y-auto bg-border md:grid-cols-2">
          {groups.map((g) => (
            <div key={g.module} className="bg-card px-5 py-4">
              <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">
                {MODULE_SHORT[g.module]}
                <span className="text-xs font-normal text-muted-foreground">{g.tests.length} tests</span>
              </h3>
              <ul className="space-y-1.5">
                {g.tests.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 text-sm">
                    <span className={cn("size-1.5 shrink-0 rounded-full", SEVERITY_STYLE[t.severityIfFail].dot)} aria-hidden />
                    <span className="w-28 shrink-0 truncate font-mono text-[0.72rem] text-muted-foreground">{t.id}</span>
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
