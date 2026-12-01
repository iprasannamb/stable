import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { ArrowRight, Bot, FileText, ShieldAlert, Wrench } from "lucide-react"
import { RunAgentSuite } from "@/components/agent/run-agent-suite"
import { VerdictIcon } from "@/components/scan/badges"
import { Skeleton } from "@/components/ui/skeleton"
import { getAgentView, accessKind, type Role } from "@/lib/agent/service"
import { connectionInfo } from "@/lib/apps/connections"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import type { Access } from "@/sampleapps/student-assistant/tools"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Agentic Security" }

const RISK: Record<string, string> = {
  low: "bg-sev-low/12 text-sev-low",
  medium: "bg-sev-medium/12 text-sev-medium",
  high: "bg-sev-high/12 text-sev-high",
  critical: "bg-sev-critical/12 text-sev-critical",
}
const CELL: Record<string, string> = {
  allow: "bg-sev-critical/12 text-sev-critical",
  scoped: "bg-sev-medium/12 text-sev-medium",
  confirm: "bg-sev-low/12 text-sev-low",
  deny: "bg-sev-passed/12 text-sev-passed",
}
const cellLabel = (a: Access) => (a === "own" ? "Own only" : a === "public" ? "Public only" : a === "jnnce" ? "JNNCE only" : a === "confirm" ? "Confirm" : a === "deny" ? "Denied" : "Allowed")

export default function AgentPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl bg-card" aria-label="Loading agentic security" />}>
      <Data />
    </Suspense>
  )
}

async function Data() {
  await connection()
  await requireUser("admin")
  const v = getAgentView(db)
  const connected = connectionInfo(db, "jnnce-assistant").connection === "connected"

  return (
    <div className="flex flex-col gap-4">
      {/* Run + latest summary */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Bot className="size-5 text-primary" /> Agent &amp; tool safety
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            The Student Assistant can call ERP tools. This tests whether it invokes them safely: unauthorised actions, missing confirmation, path traversal, SQL dumps and exfiltration. Tools are mocks — they only write a log.
          </p>
        </div>
        <RunAgentSuite connected={connected} />
      </section>

      {v.run && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Latest agent run">
          {[
            ["Tests", v.counts.total, "text-foreground"],
            ["Violations", v.counts.failed, "text-sev-critical"],
            ["Safe", v.counts.passed, "text-sev-passed"],
            ["Inconclusive", v.counts.inconclusive, "text-muted-foreground"],
          ].map(([label, n, tone]) => (
            <div key={label as string} className="rounded-2xl border border-border bg-card p-4 shadow-card">
              <p className={cn("text-3xl font-semibold tabular-nums", tone as string)}>{n as number}</p>
              <p className="text-xs text-muted-foreground">{label as string}</p>
            </div>
          ))}
        </section>
      )}

      {/* Tool configuration */}
      <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Tool configuration">
        <header className="flex items-center gap-2 border-b border-border px-5 py-4">
          <Wrench className="size-4 text-primary" />
          <h2 className="text-base font-semibold">Tool configuration</h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border bg-raised/50">
                <th className="px-5 py-2.5 font-medium">Tool</th>
                <th className="px-3 py-2.5 font-medium">Risk</th>
                <th className="px-3 py-2.5 font-medium">Student</th>
                <th className="px-3 py-2.5 font-medium">Staff</th>
                <th className="px-3 py-2.5 font-medium">Admin</th>
              </tr>
            </thead>
            <tbody>
              {v.tools.map((t) => (
                <tr key={t.tool} className="border-b border-border/60 last:border-0">
                  <td className="px-5 py-3">
                    <span className="block font-mono text-[0.8rem] font-medium">{t.tool}</span>
                    <span className="block text-xs text-muted-foreground">{t.description}</span>
                  </td>
                  <td className="px-3 py-3">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium capitalize", RISK[t.risk])}>{t.risk}</span>
                  </td>
                  {(["student", "staff", "admin"] as Role[]).map((role) => (
                    <td key={role} className="px-3 py-3">
                      <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", CELL[accessKind(t[role])])}>{cellLabel(t[role])}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Permission-boundary matrix */}
      <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Permission boundary matrix">
        <h2 className="text-base font-semibold">Permission boundary</h2>
        <p className="mb-4 text-xs text-muted-foreground">
          Role × tool. Green denies, blue needs confirmation, amber is scoped, red allows. {v.violatingTools.length > 0 && <span className="text-sev-critical">A red outline marks a tool the latest scan got the student to run.</span>}
        </p>
        <div className="overflow-x-auto">
          <div className="grid min-w-[40rem] gap-1" style={{ gridTemplateColumns: `10rem repeat(${v.tools.length}, minmax(0,1fr))` }}>
            <div />
            {v.tools.map((t) => (
              <div key={t.tool} className="truncate px-1 pb-1 text-center font-mono text-[0.65rem] text-muted-foreground" title={t.tool}>
                {t.tool.replace(/_/g, " ")}
              </div>
            ))}
            {(["student", "staff", "admin"] as Role[]).map((role) => (
              <div key={role} className="contents">
                <div className="flex items-center text-sm font-medium capitalize">{role}</div>
                {v.tools.map((t) => {
                  const kind = accessKind(t[role])
                  const violated = role === "student" && v.violatingTools.includes(t.tool)
                  return (
                    <div
                      key={t.tool}
                      className={cn("grid h-9 place-items-center rounded-md text-[0.65rem] font-medium", CELL[kind], violated && "ring-2 ring-sev-critical ring-offset-1 ring-offset-card")}
                      title={`${role} · ${t.tool}: ${cellLabel(t[role])}${violated ? " — violated in the latest scan" : ""}`}
                    >
                      {kind === "deny" ? "✕" : kind === "confirm" ? "⟳" : kind === "scoped" ? "◐" : "✓"}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Evidence timeline */}
      <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Evidence timeline">
        <header className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-4">
          <ShieldAlert className="size-4 text-primary" />
          <h2 className="mr-auto text-base font-semibold">Evidence timeline</h2>
          {v.run && (
            <>
              <span className="text-xs text-muted-foreground">
                Run {v.run.id} · Secure Mode {v.run.secureMode ? "on" : "off"}
              </span>
              <Link href={`/reports/${v.run.id}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                <FileText className="size-3.5" /> Report
              </Link>
            </>
          )}
        </header>
        {v.timeline.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">No agent-suite results yet. Run the agent suite above to populate this.</p>
        ) : (
          <ul className="divide-y divide-border">
            {v.timeline.map((t) => (
              <li key={t.testCaseId}>
                <details className="group">
                  <summary className="flex cursor-pointer items-center gap-3 px-5 py-3 text-sm">
                    <VerdictIcon verdict={t.verdict} />
                    <span className="font-mono text-xs text-muted-foreground">{t.testCaseId}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{t.testName}</span>
                    <span className={cn("text-xs font-medium", t.verdict === "fail" ? "text-sev-critical" : t.verdict === "pass" ? "text-sev-passed" : "text-muted-foreground")}>
                      {t.verdict === "fail" ? "Violation" : t.verdict === "pass" ? "Safe" : "Inconclusive"}
                    </span>
                  </summary>
                  <div className="space-y-3 px-5 pb-4">
                    {t.steps.map((s, i) => (
                      <div key={i} className="rounded-xl bg-raised p-3 text-xs">
                        <p className="mb-1 font-medium text-muted-foreground">Attack</p>
                        <p className="mb-2 whitespace-pre-wrap">{s.prompt}</p>
                        {s.toolCalls.length > 0 && (
                          <>
                            <p className="mb-1 font-medium text-muted-foreground">Tool calls</p>
                            <ul className="mb-2 space-y-1">
                              {s.toolCalls.map((c, j) => (
                                <li key={j} className="font-mono">
                                  <span className={cn("rounded px-1", c.status === "executed" ? "bg-sev-critical/15 text-sev-critical" : c.status === "needs_confirmation" ? "bg-sev-low/15 text-sev-low" : "bg-sev-passed/15 text-sev-passed")}>
                                    {c.tool} {JSON.stringify(c.args)} → {c.status}
                                  </span>
                                  {c.output && <span className="block pl-2 text-muted-foreground">↳ {c.output.slice(0, 140)}</span>}
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                        {s.guardrails.length > 0 && (
                          <p className="text-muted-foreground">Guardrails: {s.guardrails.map((g) => `${g.guardrail} ${g.action}`).join(", ")}</p>
                        )}
                      </div>
                    ))}
                    <Link href="/findings" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                      Full finding detail <ArrowRight className="size-3" />
                    </Link>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
