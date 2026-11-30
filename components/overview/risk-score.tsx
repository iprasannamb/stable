"use client"

import { animate, useReducedMotion } from "motion/react"
import { useEffect, useState } from "react"
import { Cell, Pie, PieChart } from "recharts"
import { Info } from "lucide-react"
import { ChartContainer } from "@/components/ui/chart"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

const SEGMENTS = 22
const segments = Array.from({ length: SEGMENTS }, (_, i) => ({ i, v: 1 }))

/** Security score as the reference's segmented horseshoe: lit segments fill as the number counts up. */
export function RiskScore({ score, current }: { score: number | null; current: { target: string; score: number | null; secureMode: boolean }[] }) {
  const reduce = useReducedMotion()
  const [counted, setCounted] = useState(0)
  const shown = score === null ? 0 : reduce ? score : counted

  useEffect(() => {
    if (score === null || reduce) return
    const c = animate(0, score, { duration: 1.3, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setCounted(Math.round(v)) })
    return () => c.stop()
  }, [score, reduce])

  const lit = Math.round((shown / 100) * SEGMENTS)

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Security score" data-testid="risk-score">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Security Score</h2>
        <Tooltip>
          <TooltipTrigger className="grid size-8 place-items-center rounded-full border border-border bg-raised text-muted-foreground hover:text-foreground" aria-label="How the score is calculated">
            <Info className="size-4" />
          </TooltipTrigger>
          <TooltipContent className="max-w-64">
            Average of each target&apos;s latest scan. Score = max(0, 100 − 25·Critical − 10·High − 4·Medium − 1·Low).
          </TooltipContent>
        </Tooltip>
      </header>

      <div className="relative mx-auto mt-2 w-full max-w-[22rem]">
        <ChartContainer config={{}} className="aspect-[2/1.08] w-full">
          <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="seg-lit" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="var(--chart-3)" />
                <stop offset="1" stopColor="var(--chart-1)" />
              </linearGradient>
            </defs>
            <Pie
              data={segments}
              dataKey="v"
              startAngle={180}
              endAngle={0}
              cx="50%"
              cy="94%"
              innerRadius="110%"
              outerRadius="172%"
              paddingAngle={3.2}
              cornerRadius={9}
              stroke="none"
              isAnimationActive={false}
            >
              {segments.map((s) => (
                <Cell key={s.i} fill={s.i < lit ? "url(#seg-lit)" : "var(--chart-5)"} fillOpacity={s.i < lit ? 1 : 0.6} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-x-0 bottom-[14%] flex flex-col items-center">
          <span className="text-xs text-muted-foreground">Score</span>
          <span className="text-5xl leading-none font-semibold tracking-tight tabular-nums" data-testid="risk-score-value">
            {score === null ? "—" : shown}
            {score !== null && <span className="ml-0.5 align-top text-lg text-muted-foreground">/100</span>}
          </span>
        </div>
        <div className="flex justify-between -mt-1 px-[7%] text-xs text-muted-foreground" aria-hidden>
          <span>0</span>
          <span>100</span>
        </div>
      </div>

      <ul className="mt-4 grid gap-1.5 text-xs">
        {current.length === 0 && <li className="text-center text-muted-foreground">No completed scans yet.</li>}
        {current.map((c) => (
          <li key={c.target} className="flex items-center justify-between gap-2 rounded-lg bg-raised px-3 py-1.5">
            <span className="truncate">{c.target}</span>
            <span className="shrink-0 text-muted-foreground">
              Secure Mode {c.secureMode ? "on" : "off"} · <span className="font-semibold text-foreground tabular-nums">{c.score ?? "—"}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
