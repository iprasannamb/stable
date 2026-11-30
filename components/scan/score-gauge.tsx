"use client"

import { animate, useReducedMotion } from "motion/react"
import { useEffect, useId, useState } from "react"
import { cn } from "@/lib/utils"

const BARS = 26
/** Round SVG coordinates so server and browser render identical attributes (no hydration mismatch). */
const r2 = (n: number) => Math.round(n * 100) / 100
const START = 150 // degrees clockwise from 3 o'clock: lower left
const SWEEP = 240 // through 12 o'clock to lower right, a horseshoe like the reference

/** Security score as an arc of rounded bars that fill as the number counts up. Colour follows the risk band. */
export function ScoreGauge({ score, size = 240, label = "Security score" }: { score: number | null; size?: number; label?: string }) {
  const reduce = useReducedMotion()
  const id = useId()
  const [counted, setShown] = useState(0)
  const shown = reduce ? (score ?? 0) : counted

  useEffect(() => {
    if (score === null || reduce) return
    const controls = animate(0, score, { duration: 1.2, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setShown(Math.round(v)) })
    return () => controls.stop()
  }, [score, reduce])

  const lit = Math.round((shown / 100) * BARS)
  const band = score === null ? "muted" : score >= 80 ? "good" : score >= 50 ? "warn" : "bad"
  const color = { good: "var(--sev-passed)", warn: "var(--sev-medium)", bad: "var(--sev-critical)", muted: "var(--muted-foreground)" }[band]
  const c = size / 2
  const rOuter = size * 0.46
  const rInner = size * 0.32

  return (
    <figure className="relative mx-auto" style={{ width: size, height: size * 0.78 }} aria-label={`${label}: ${score ?? "not available"} out of 100`} role="img">
      <svg viewBox={`0 0 ${size} ${size * 0.78}`} className="h-full w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor={color} stopOpacity="0.75" />
            <stop offset="1" stopColor={color} />
          </linearGradient>
        </defs>
        {Array.from({ length: BARS }, (_, i) => {
          const a = ((START + (SWEEP * i) / (BARS - 1)) * Math.PI) / 180
          return (
            <line
              key={i}
              x1={r2(c + rInner * Math.cos(a))}
              y1={r2(c + rInner * Math.sin(a))}
              x2={r2(c + rOuter * Math.cos(a))}
              y2={r2(c + rOuter * Math.sin(a))}
              stroke={i < lit ? `url(#${id})` : "var(--chart-5)"}
              strokeOpacity={i < lit ? 1 : 0.55}
              strokeWidth={size * 0.045}
              strokeLinecap="round"
            />
          )
        })}
      </svg>
      <figcaption className="absolute inset-x-0 flex flex-col items-center" style={{ top: size * 0.33 }}>
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className={cn("font-semibold tabular-nums tracking-tight", score === null && "text-muted-foreground")} style={{ fontSize: size * 0.2, lineHeight: 1.05 }}>
          {score === null ? "—" : shown}
        </span>
        <span className="text-xs text-muted-foreground">out of 100</span>
      </figcaption>
    </figure>
  )
}
