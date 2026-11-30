"use client"

import { Line, LineChart, Tooltip, YAxis } from "recharts"
import { TrendingDown, TrendingUp } from "lucide-react"
import { ChartContainer } from "@/components/ui/chart"
import type { OverviewSeriesPoint } from "@/lib/overview"
import { cn } from "@/lib/utils"

const fmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso))

function Tip({ active, payload }: { active?: boolean; payload?: { payload: OverviewSeriesPoint }[] }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-lg">
      <p className="font-medium">
        Score {d.score} · {d.target}
      </p>
      <p className="text-muted-foreground">
        Secure Mode {d.secureMode ? "on" : "off"} · {fmt(d.at)}
      </p>
    </div>
  )
}

/** Security score over the last completed scans (Module 8: trends). Real run data, no placeholders. */
export function ScoreTrend({ series }: { series: OverviewSeriesPoint[] }) {
  const points = series.slice(-16)
  const latest = points.at(-1)?.score ?? null
  const prev = points.length > 1 ? points.at(-2)!.score : null
  const delta = latest !== null && prev !== null ? latest - prev : null

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Security score trend" data-testid="score-trend">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Score trend</h2>
        {delta !== null && (
          <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums", delta >= 0 ? "bg-sev-passed/12 text-sev-passed" : "bg-sev-critical/12 text-sev-critical")}>
            {delta >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
            {delta >= 0 ? "+" : ""}
            {delta}
          </span>
        )}
      </header>
      {points.length < 2 ? (
        <p className="mt-6 text-sm text-muted-foreground">Run two or more scans to see how the score moves over time.</p>
      ) : (
        <>
          <p className="mt-1 text-xs text-muted-foreground">Last {points.length} completed scans</p>
          <ChartContainer config={{ score: { label: "Score", color: "var(--chart-1)" } }} className="mt-3 h-28 w-full">
            <LineChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: -28 }}>
              <YAxis domain={[0, 100]} tickCount={3} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} width={32} />
              <Tooltip content={<Tip />} cursor={{ stroke: "var(--border)" }} />
              <Line type="monotone" dataKey="score" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 2, fill: "var(--chart-1)" }} activeDot={{ r: 4 }} isAnimationActive={false} />
            </LineChart>
          </ChartContainer>
        </>
      )}
    </section>
  )
}
