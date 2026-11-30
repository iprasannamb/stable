"use client"

import { useEffect, useState } from "react"

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" })

function format(date: Date) {
  const s = Math.round((date.getTime() - Date.now()) / 1000)
  if (Math.abs(s) < 45) return "just now"
  const m = Math.round(s / 60)
  if (Math.abs(m) < 60) return rtf.format(m, "minute")
  const h = Math.round(m / 60)
  if (Math.abs(h) < 24) return rtf.format(h, "hour")
  return rtf.format(Math.round(h / 24), "day")
}

/** "3 minutes ago", computed in the browser and kept fresh. The ISO time is in the tooltip. */
export function RelativeTime({ date }: { date: string | Date }) {
  const d = new Date(date)
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])
  return (
    <time dateTime={d.toISOString()} title={d.toLocaleString()} suppressHydrationWarning>
      {format(d)}
    </time>
  )
}
