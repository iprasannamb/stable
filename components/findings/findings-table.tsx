"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { ChevronRight, Search, ShieldCheck } from "lucide-react"
import { MODULE_SHORT, SEVERITY_STYLE, SeverityBadge, type Severity } from "@/components/scan/badges"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { FindingRow } from "@/lib/findings/service"
import { cn } from "@/lib/utils"

const ALL = "all"
const SEV: Severity[] = ["critical", "high", "medium", "low"]
type Row = Omit<FindingRow, "createdAt" | "reviewedAt"> & { createdAt: string; reviewedAt: string | null }

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-full rounded-full sm:w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All {label.toLowerCase()}</SelectItem>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function FindingsTable({ rows }: { rows: Row[] }) {
  const [q, setQ] = useState("")
  const [target, setTarget] = useState(ALL)
  const [module, setModule] = useState(ALL)
  const [severity, setSeverity] = useState(ALL)
  const [owasp, setOwasp] = useState(ALL)
  const [status, setStatus] = useState("open")
  const [detector, setDetector] = useState(ALL)

  const opts = useMemo(
    () => ({
      targets: [...new Map(rows.map((r) => [r.targetId, r.targetName])).entries()],
      owasp: [...new Set(rows.map((r) => r.owasp))].sort().map((o) => [o, o] as [string, string]),
      detectors: [...new Set(rows.map((r) => r.detector))].sort().map((d) => [d, d.replace(/_/g, " ")] as [string, string]),
    }),
    [rows],
  )
  const shown = rows.filter(
    (r) =>
      (target === ALL || r.targetId === target) &&
      (module === ALL || r.module === module) &&
      (severity === ALL || r.severity === severity) &&
      (owasp === ALL || r.owasp === owasp) &&
      (status === ALL || r.status === status) &&
      (detector === ALL || r.detector === detector) &&
      (!q.trim() || `${r.title} ${r.testCaseId} ${r.runId}`.toLowerCase().includes(q.trim().toLowerCase())),
  )
  const open = rows.filter((r) => r.status === "open")

  return (
    <div className="flex flex-col gap-4">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="Open findings by severity">
        {SEV.map((s) => {
          const n = open.filter((r) => r.severity === s).length
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                setSeverity(severity === s ? ALL : s)
                setStatus("open")
              }}
              aria-pressed={severity === s}
              className={cn("rounded-2xl border bg-card p-4 text-left shadow-card transition-colors", severity === s ? "border-primary/50" : "border-border hover:border-primary/30")}
            >
              <p className={cn("text-3xl font-semibold tabular-nums", n ? SEVERITY_STYLE[s].text : "text-muted-foreground")}>{n}</p>
              <p className="text-xs text-muted-foreground">open {SEVERITY_STYLE[s].label.toLowerCase()}</p>
            </button>
          )
        })}
        <div className="col-span-2 rounded-2xl border border-border bg-card p-4 shadow-card md:col-span-1">
          <p className="text-3xl font-semibold tabular-nums">{rows.length - open.length}</p>
          <p className="text-xs text-muted-foreground">reviewed of {rows.length}</p>
        </div>
      </section>

      <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Findings">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-4">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search findings" aria-label="Search findings" className="h-9 rounded-full pl-9" />
          </div>
          <Filter label="Statuses" value={status} onChange={setStatus} options={[["open", "Open"], ["confirmed", "Confirmed"], ["dismissed", "Dismissed"]]} />
          <Filter label="Targets" value={target} onChange={setTarget} options={opts.targets} />
          <Filter label="Modules" value={module} onChange={setModule} options={Object.entries(MODULE_SHORT)} />
          <Filter label="Severities" value={severity} onChange={setSeverity} options={SEV.map((s) => [s, SEVERITY_STYLE[s].label])} />
          <Filter label="OWASP" value={owasp} onChange={setOwasp} options={opts.owasp} />
          <Filter label="Detectors" value={detector} onChange={setDetector} options={opts.detectors} />
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <ShieldCheck className="size-6 text-sev-passed" />
            <p className="font-medium">No findings yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">Failed attacks show up here with their evidence after you run a scan.</p>
            <Link href="/run" className="text-sm text-primary underline-offset-4 hover:underline">
              Run a scan
            </Link>
          </div>
        ) : shown.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-muted-foreground">No findings match these filters.</p>
        ) : (
          <ul className="divide-y divide-border" data-testid="findings-list">
            {shown.slice(0, 200).map((r) => (
              <li key={r.id}>
                <Link href={`/findings/${r.id}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-raised/60" data-testid={`finding-${r.id}`}>
                  <SeverityBadge severity={r.severity} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {r.targetName} · {MODULE_SHORT[r.module]} · {r.owasp} · {r.detector.replace(/_/g, " ")} · Secure Mode {r.secureMode ? "on" : "off"}
                    </span>
                  </span>
                  <span className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className={cn("hidden rounded-full px-2 py-0.5 sm:inline", r.status === "open" ? "bg-sev-medium/12 text-sev-medium" : r.status === "confirmed" ? "bg-primary/12 text-primary" : "bg-muted")}>
                      {r.status}
                      {r.reviewedBy && ` by ${r.reviewedBy}`}
                    </span>
                    <ChevronRight className="size-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
