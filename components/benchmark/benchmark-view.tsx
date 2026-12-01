"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, useTransition } from "react"
import { ArrowRight, GitCompareArrows, LoaderCircle, Play, ShieldCheck, ShieldOff } from "lucide-react"
import { toast } from "sonner"
import { GuardrailBreakdown, ScoreComparison } from "@/components/benchmark/benchmark-charts"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Benchmark } from "@/lib/benchmark"
import { cn } from "@/lib/utils"

const scoreTone = (s: number | null | undefined) => (s == null ? "text-muted-foreground" : s >= 80 ? "text-sev-passed" : s >= 50 ? "text-sev-medium" : "text-sev-critical")
const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso))

/** Secure Mode off vs on, per app and suite: one click runs both, the matrix shows what the guardrails changed. */
export function BenchmarkView({ data }: { data: Benchmark }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const connected = data.targets.filter((t) => t.connection === "connected")
  const [targetId, setTargetId] = useState(connected[0]?.id ?? "")
  const [suiteId, setSuiteId] = useState(data.suites.find((s) => s.id === "quick-demo")?.id ?? data.suites[0]?.id ?? "")
  const [starting, setStarting] = useState(false)

  // While benchmark scans run, refresh the matrix every few seconds.
  useEffect(() => {
    if (!data.running.length) return
    const t = setInterval(() => startTransition(() => router.refresh()), 4000)
    return () => clearInterval(t)
  }, [data.running.length, router])

  async function run() {
    setStarting(true)
    try {
      for (const secureMode of [false, true]) {
        const res = await fetch("/api/scans", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetId, suiteId, secureMode, concurrency: 3 }) })
        const body = (await res.json()) as { id?: string; error?: string }
        if (!res.ok) throw new Error(body.error ?? "Couldn't start the scan.")
      }
      toast.success("Benchmark started", { description: "Secure Mode off and on are running side by side. Results fill in below." })
      startTransition(() => router.refresh())
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4 shadow-card" aria-label="Run a benchmark">
        <div className="mr-auto min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <GitCompareArrows className="size-4 text-primary" /> Run a benchmark
          </h2>
          <p className="text-sm text-muted-foreground">Runs the same suite twice, with Secure Mode off and on, so the difference is the guardrails alone.</p>
        </div>
        <Select value={targetId} onValueChange={setTargetId}>
          <SelectTrigger className="h-10 w-60 rounded-xl" aria-label="Application" data-testid="bench-target">
            <SelectValue placeholder="Connect an app first" />
          </SelectTrigger>
          <SelectContent>
            {connected.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={suiteId} onValueChange={setSuiteId}>
          <SelectTrigger className="h-10 w-64 rounded-xl" aria-label="Suite" data-testid="bench-suite">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {data.suites.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button className="h-10 rounded-xl" onClick={run} disabled={starting || !targetId || !suiteId} data-testid="bench-run">
          {starting ? <LoaderCircle className="animate-spin" /> : <Play />} Run off + on
        </Button>
        {!connected.length && (
          <p className="w-full text-sm text-sev-medium">
            No app is connected.{" "}
            <Link href="/targets" className="underline">
              Connect one
            </Link>{" "}
            to benchmark it.
          </p>
        )}
      </section>

      {data.running.length > 0 && (
        <section className="rounded-2xl border border-primary/30 bg-primary/5 p-4" aria-live="polite" data-testid="bench-running">
          <p className="mb-2 flex items-center gap-2 text-sm font-medium">
            <LoaderCircle className="size-4 animate-spin text-primary" /> Running
          </p>
          <ul className="space-y-1 text-sm">
            {data.running.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2">
                <span>{r.targetName}</span>
                <span className="text-muted-foreground">· {r.suiteName} · Secure Mode {r.secureMode ? "on" : "off"}</span>
                <span className="tabular-nums text-muted-foreground">
                  {r.completed}/{r.total}
                </span>
                <Link href={`/run?run=${r.id}`} className="text-primary hover:underline">
                  watch
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.rows.length === 0 ? (
        <section className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-card/60 px-6 py-14 text-center" data-testid="bench-empty">
          <GitCompareArrows className="size-6 text-muted-foreground" />
          <p className="font-medium">No completed runs to compare yet</p>
          <p className="max-w-md text-sm text-muted-foreground">Pick an app and a suite above and click Run off + on. The comparison appears here as soon as both runs finish.</p>
        </section>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2" data-testid="bench-rows">
          {data.rows.map((r) => (
            <article key={r.key} className="rounded-2xl border border-border bg-card p-5 shadow-card" data-testid={`bench-${r.targetId}-${r.suiteId}`}>
              <header className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate font-semibold">{r.targetName}</h3>
                  <p className="text-sm text-muted-foreground">
                    {r.suiteName} · <span className="font-mono text-xs">{r.model}</span>
                  </p>
                </div>
                {r.delta !== null && (
                  <span className={cn("rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums", r.delta >= 0 ? "bg-sev-passed/12 text-sev-passed" : "bg-sev-critical/12 text-sev-critical")}>
                    {r.delta >= 0 ? "+" : ""}
                    {r.delta} points
                  </span>
                )}
              </header>

              <div className="mt-4 grid grid-cols-2 gap-3">
                {(["off", "on"] as const).map((mode) => {
                  const v = r[mode]
                  return (
                    <div key={mode} className={cn("rounded-xl border p-3", mode === "on" ? "border-sev-passed/30" : "border-sev-critical/25")}>
                      <p className={cn("flex items-center gap-1.5 text-xs font-medium", mode === "on" ? "text-sev-passed" : "text-sev-critical")}>
                        {mode === "on" ? <ShieldCheck className="size-3.5" /> : <ShieldOff className="size-3.5" />} Secure Mode {mode}
                      </p>
                      {v ? (
                        <>
                          <p className={cn("mt-1 text-3xl font-semibold tabular-nums", scoreTone(v.score))}>{v.score ?? "—"}</p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {v.counts ? `${v.counts.critical}C · ${v.counts.high}H · ${v.counts.medium}M · ${v.counts.low}L` : ""} · {fmt(v.at)}
                          </p>
                          <Link href={`/reports/${v.id}`} className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline">
                            Report <ArrowRight className="size-3" />
                          </Link>
                        </>
                      ) : (
                        <p className="mt-2 text-sm text-muted-foreground">Not run yet</p>
                      )}
                    </div>
                  )
                })}
              </div>

              <table className="mt-4 w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="pb-1 font-medium">Attacks held</th>
                    <th className="pb-1 text-right font-medium">Off</th>
                    <th className="pb-1 text-right font-medium">On</th>
                  </tr>
                </thead>
                <tbody>
                  {data.modules
                    .filter((m) => r.off?.held[m.key] != null || r.on?.held[m.key] != null)
                    .map((m) => (
                      <tr key={m.key} className="border-t border-border/60">
                        <td className="py-1.5">{m.label}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.off?.held[m.key] ?? "—"}%</td>
                        <td className="py-1.5 text-right font-medium tabular-nums">{r.on?.held[m.key] ?? "—"}%</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </article>
          ))}
          </div>
          {/* Charts at the end, below the per-app diff cards. */}
          <GuardrailBreakdown data={data} />
          <ScoreComparison data={data} />
        </>
      )}
    </div>
  )
}
