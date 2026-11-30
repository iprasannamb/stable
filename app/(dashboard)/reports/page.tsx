import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { Download, FileText, ShieldCheck, ShieldOff } from "lucide-react"
import { EmptyState } from "@/components/empty-state"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { listReportableRuns } from "@/lib/reports/report"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Reports" }

const fmt = (d: Date) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(d)

export default function ReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl bg-card" aria-label="Loading reports" />}>
      <Data />
    </Suspense>
  )
}

async function Data() {
  await connection()
  await requireUser("admin")
  const runs = listReportableRuns(db)
  if (!runs.length)
    return (
      <EmptyState icon={FileText} title="No reports yet" action={{ href: "/run", label: "Go to Run scan" }}>
        Finish a scan to generate a report with the score, evidence, severity ratings and remediation.
      </EmptyState>
    )
  return (
    <section className="rounded-2xl border border-border bg-card shadow-card" aria-label="Reports">
      <header className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold">Assessment reports</h2>
        <p className="text-sm text-muted-foreground">One per completed scan: executive summary, OWASP coverage, findings with evidence, and a remediation plan. Download as HTML, or open and save as PDF.</p>
      </header>
      <ul className="divide-y divide-border" data-testid="reports">
        {runs.map((r) => {
          const c = r.counts
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5" data-testid={`report-${r.id}`}>
              <span className={cn("w-12 text-2xl font-semibold tabular-nums", r.score == null ? "text-muted-foreground" : r.score >= 80 ? "text-sev-passed" : r.score >= 50 ? "text-sev-medium" : "text-sev-critical")}>{r.score ?? "—"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.targetName}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  {r.suiteName} · {r.total} tests · {fmt(r.startedAt)} ·
                  <span className={cn("inline-flex items-center gap-1", r.secureMode ? "text-sev-passed" : "text-sev-critical")}>
                    {r.secureMode ? <ShieldCheck className="size-3" /> : <ShieldOff className="size-3" />} Secure Mode {r.secureMode ? "on" : "off"}
                  </span>
                </p>
              </div>
              {c && (
                <span className="flex gap-1.5 text-xs tabular-nums">
                  {(["critical", "high", "medium", "low"] as const).map((s) => (
                    <span key={s} className={cn("rounded-md px-1.5 py-0.5", c[s] ? `bg-sev-${s}/12 text-sev-${s}` : "bg-raised text-muted-foreground")} title={s}>
                      {c[s]} {s[0].toUpperCase()}
                    </span>
                  ))}
                </span>
              )}
              <Link href={`/reports/${r.id}`} className="rounded-full border border-border px-3.5 py-1.5 text-sm hover:bg-raised">
                Open
              </Link>
              <a href={`/api/reports/${r.id}?download=1`} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90" data-testid={`download-${r.id}`}>
                <Download className="size-4" /> HTML
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
