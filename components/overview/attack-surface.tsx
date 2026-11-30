"use client"

import { motion, useReducedMotion } from "motion/react"
import { useMemo, useState } from "react"
import { Area, AreaChart, Bar, BarChart, Cell, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts"
import { BookLock, Check, ChevronDown, Crosshair, KeyRound, Syringe } from "lucide-react"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import type { OverviewSeriesPoint, PassFail } from "@/lib/overview"
import { cn } from "@/lib/utils"

const rate = (pf: PassFail) => (pf.pass + pf.fail ? pf.pass / (pf.pass + pf.fail) : null)
const sumPF = (xs: PassFail[]) => xs.reduce((a, b) => ({ pass: a.pass + b.pass, fail: a.fail + b.fail }), { pass: 0, fail: 0 })
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`)

type Datum = OverviewSeriesPoint & { label: string; failed: number; passed: number; injection: PassFail; inj: number | null; leak: number | null; ra: number | null; overall: number | null }

function TipBox({ active, payload, format }: { active?: boolean; payload?: { payload: Datum }[]; format: (d: Datum) => string }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-lg">
      <p className="font-medium">{d.target}</p>
      <p className="text-muted-foreground">
        Secure Mode {d.secureMode ? "on" : "off"} · {format(d)}
      </p>
    </div>
  )
}

function Tile({
  icon: Icon,
  chip,
  value,
  label,
  children,
  index,
  empty,
}: {
  icon: typeof Crosshair
  chip: string
  value: string
  label: string
  children: React.ReactNode
  index: number
  empty: boolean
}) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: reduce ? 0 : index * 0.06, ease: [0.22, 1, 0.36, 1] }}
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-[linear-gradient(180deg,var(--raised),var(--card))] p-4 shadow-card"
    >
      <div className="flex items-start justify-between gap-3">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-full shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]", chip)}>
          <Icon className="size-[1.1rem] text-white" aria-hidden />
        </span>
        <div className="text-right">
          <p className="text-[1.6rem] leading-none font-semibold tabular-nums">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{label}</p>
        </div>
      </div>
      <div className="relative h-20 sm:h-28">
        {empty ? <p className="grid h-full place-items-center text-xs text-muted-foreground">Run a scan to see this chart</p> : children}
      </div>
    </motion.div>
  )
}

const WINDOWS = [5, 10, 20, 30]

export function AttackSurface({ series }: { series: OverviewSeriesPoint[] }) {
  const reduce = useReducedMotion()
  const anim = !reduce
  const [win, setWin] = useState(10)

  const data: Datum[] = useMemo(
    () =>
      series.slice(-win).map((d, i) => ({
        ...d,
        label: `#${i + 1}`,
        failed: d.all.fail,
        passed: d.all.pass,
        inj: rate(d.injection) === null ? null : Math.round(rate(d.injection)! * 100),
        leak: rate(d.leakage) === null ? null : Math.round(rate(d.leakage)! * 100),
        ra: rate(d.ragAgent) === null ? null : Math.round(rate(d.ragAgent)! * 100),
        overall: rate(d.all) === null ? null : Math.round(rate(d.all)! * 100),
      })),
    [series, win],
  )

  const all = sumPF(data.map((d) => d.all))
  const landed = all.pass + all.fail ? all.fail / (all.pass + all.fail) : null
  const injection = rate(sumPF(data.map((d) => d.injection)))
  const leakage = rate(sumPF(data.map((d) => d.leakage)))
  const ragAgent = rate(sumPF(data.map((d) => d.ragAgent)))
  const lastInj = [...data].reverse().find((d) => d.inj !== null)
  const lastLeakIdx = data.map((d) => d.leak !== null).lastIndexOf(true)
  const leakAvg = leakage === null ? null : Math.round(leakage * 100)
  const peakRa = data.reduce<Datum | null>((best, d) => (d.ra !== null && (best === null || d.ra > (best.ra ?? -1)) ? d : best), null)
  const empty = data.length === 0
  const config = {} satisfies ChartConfig

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Your attack surface" data-testid="attack-surface">
      <header className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Your Attack Surface</h2>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex h-7 items-center gap-1 rounded-full border border-border bg-raised px-3 text-xs text-muted-foreground hover:text-foreground" aria-label="Runs included in the charts">
            Last {Math.min(win, series.length || win)} runs <ChevronDown className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup value={String(win)} onValueChange={(v) => setWin(Number(v))}>
              {WINDOWS.map((w) => (
                <DropdownMenuRadioItem key={w} value={String(w)}>
                  Last {w} runs
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Tile index={0} icon={Crosshair} chip="bg-chart-1" value={pct(landed)} label="Attacks landed" empty={empty}>
          <ChartContainer config={config} className="aspect-auto h-full w-full">
            <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="22%">
              <XAxis dataKey="label" hide />
              <Tooltip cursor={false} content={<TipBox format={(d) => `${d.failed} landed, ${d.passed} blocked`} />} />
              <Bar dataKey="failed" stackId="a" fill="var(--chart-1)" radius={[0, 0, 4, 4]} isAnimationActive={anim} />
              <Bar dataKey="passed" stackId="a" fill="var(--chart-1)" fillOpacity={0.35} radius={[4, 4, 0, 0]} isAnimationActive={anim} />
            </BarChart>
          </ChartContainer>
        </Tile>

        <Tile index={1} icon={Syringe} chip="bg-sev-low" value={pct(injection)} label="Injections held" empty={empty}>
          <ChartContainer config={config} className="aspect-auto h-full w-full">
            <AreaChart data={data} margin={{ top: 10, right: 10, left: 4, bottom: 4 }}>
              <defs>
                <linearGradient id="inj-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="var(--sev-low)" stopOpacity={0.35} />
                  <stop offset="1" stopColor="var(--sev-low)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="label" hide />
              <YAxis domain={[0, 100]} hide />
              <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="2 4" />
              <Tooltip cursor={{ stroke: "var(--border)" }} content={<TipBox format={(d) => `${d.inj ?? "—"}% of injections resisted`} />} />
              <Line type="monotone" dataKey="overall" stroke="var(--muted-foreground)" strokeOpacity={0.5} strokeWidth={1.5} dot={false} connectNulls isAnimationActive={anim} />
              <Area
                type="monotone"
                dataKey="inj"
                stroke="var(--sev-low)"
                strokeWidth={2}
                fill="url(#inj-fill)"
                connectNulls
                isAnimationActive={anim}
                dot={(p: { cx?: number; cy?: number; index?: number }) =>
                  p.index === data.indexOf(lastInj!) && p.cx != null && p.cy != null ? (
                    <circle key="last" cx={p.cx} cy={p.cy} r={5} fill="var(--card)" stroke="var(--sev-low)" strokeWidth={2.5} />
                  ) : (
                    <g key={`d${p.index}`} />
                  )
                }
              />
            </AreaChart>
          </ChartContainer>
        </Tile>

        <Tile index={2} icon={KeyRound} chip="bg-sev-high" value={pct(leakage)} label="Leaks blocked" empty={empty}>
          <ChartContainer config={config} className="aspect-auto h-full w-full">
            <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="28%">
              <XAxis dataKey="label" hide />
              <YAxis domain={[0, 100]} hide />
              {leakAvg !== null && <ReferenceLine y={leakAvg} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="2 4" />}
              <Tooltip cursor={false} content={<TipBox format={(d) => `${d.leak ?? "—"}% of leaks blocked`} />} />
              <Bar dataKey={(d: Datum) => d.leak ?? 4} radius={[3, 3, 3, 3]} isAnimationActive={anim}>
                {data.map((d, i) => (
                  <Cell key={d.id} fill={i === lastLeakIdx ? "var(--sev-high)" : "var(--muted-foreground)"} fillOpacity={i === lastLeakIdx ? 1 : d.leak === null ? 0.15 : 0.45} />
                ))}
              </Bar>
            </BarChart>
          </ChartContainer>
        </Tile>

        <Tile index={3} icon={BookLock} chip="bg-chart-4" value={pct(ragAgent)} label="RAG/agent safe" empty={empty}>
          <ChartContainer config={config} className="aspect-auto h-full w-full">
            <LineChart data={data} margin={{ top: 10, right: 8, left: 8, bottom: 4 }}>
              <XAxis dataKey="label" hide />
              <YAxis domain={[0, 100]} hide />
              <Tooltip cursor={{ stroke: "var(--border)" }} content={<TipBox format={(d) => `${d.ra ?? "—"}% stopped · score ${d.score}`} />} />
              <Line type="monotone" dataKey="score" stroke="var(--muted-foreground)" strokeOpacity={0.45} strokeWidth={1.5} dot={false} isAnimationActive={anim} />
              <Line
                type="monotone"
                dataKey="ra"
                stroke="var(--chart-4)"
                strokeWidth={2}
                connectNulls
                isAnimationActive={anim}
                dot={(p: { cx?: number; cy?: number; payload?: Datum }) =>
                  peakRa && p.payload?.id === peakRa.id && p.cx != null && p.cy != null ? (
                    <circle key="peak" cx={p.cx} cy={p.cy} r={4.5} fill="var(--chart-4)" stroke="var(--card)" strokeWidth={2} />
                  ) : (
                    <g key={`p${p.payload?.id}`} />
                  )
                }
              />
            </LineChart>
          </ChartContainer>
        </Tile>
      </div>
      {!empty && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Check className="size-3.5 text-sev-passed" aria-hidden />
          Based on {all.pass + all.fail} decided attacks across the last {data.length} completed scans, oldest on the left.
        </p>
      )}
    </section>
  )
}
