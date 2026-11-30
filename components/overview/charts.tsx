/** Small, dependency-free SVG charts in the reference's style: thin rounded bars and a soft line. */
import { cn } from "@/lib/utils"

type Point = { score: number; secureMode: boolean; target: string; id: string }

/** Score trend across runs. Dots are green for Secure Mode runs and red for unprotected ones. */
export function TrendChart({ points, height = 140 }: { points: Point[]; height?: number }) {
  const w = 600
  const pad = 12
  if (points.length === 0) return <p className="text-sm text-muted-foreground">Run a scan to start the trend.</p>
  const x = (i: number) => (points.length === 1 ? w / 2 : pad + (i * (w - pad * 2)) / (points.length - 1))
  const y = (s: number) => pad + ((100 - s) / 100) * (height - pad * 2)
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(" ")
  const area = `${line} L${x(points.length - 1).toFixed(1)},${height - pad} L${x(0).toFixed(1)},${height - pad} Z`

  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="h-auto w-full" role="img" aria-label={`Score trend over the last ${points.length} runs`} preserveAspectRatio="none">
      <defs>
        <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--chart-1)" stopOpacity="0.28" />
          <stop offset="1" stopColor="var(--chart-1)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 50, 100].map((g) => (
        <line key={g} x1={pad} x2={w - pad} y1={y(g)} y2={y(g)} stroke="var(--border)" strokeDasharray="3 5" />
      ))}
      <path d={area} fill="url(#trend-fill)" />
      <path d={line} fill="none" stroke="var(--chart-1)" strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {points.map((p, i) => (
        <circle key={p.id} cx={x(i)} cy={y(p.score)} r={4} fill={p.secureMode ? "var(--sev-passed)" : "var(--sev-critical)"} stroke="var(--card)" strokeWidth={2}>
          <title>{`${p.target} · Secure Mode ${p.secureMode ? "on" : "off"} · ${p.score}/100`}</title>
        </circle>
      ))}
    </svg>
  )
}

/** Mini column chart: one bar per recent run of a target, tallest = safest. */
export function MiniBars({ values, className }: { values: { score: number; secureMode: boolean }[]; className?: string }) {
  const bars = values.slice(-10)
  return (
    <div className={cn("flex h-14 items-end gap-1", className)} aria-hidden>
      {Array.from({ length: 10 }, (_, i) => {
        const v = bars[i - (10 - bars.length)]
        return (
          <span
            key={i}
            className={cn("w-full rounded-full", v ? (v.secureMode ? "bg-sev-passed/80" : "bg-sev-critical/70") : "bg-chart-5/40")}
            style={{ height: `${v ? Math.max(8, v.score) : 18}%` }}
          />
        )
      })}
    </div>
  )
}
