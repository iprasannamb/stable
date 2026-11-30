import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { ArrowRight, PlugZap, Play, ShieldCheck, UserCheck } from "lucide-react"
import { MiniBars, TrendChart } from "@/components/overview/charts"
import { QuickStart } from "@/components/overview/quick-start"
import { SEVERITY_STYLE, SeverityBadge } from "@/components/scan/badges"
import { ScoreGauge } from "@/components/scan/score-gauge"
import { TypeChip } from "@/components/targets/status"
import { Skeleton } from "@/components/ui/skeleton"
import { db } from "@/lib/db"
import { getOverview, type Overview } from "@/lib/overview"
import { getConnectedTarget } from "@/lib/targets/current"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Overview" }

export default function OverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]" aria-busy="true" aria-label="Loading overview">
          <Skeleton className="h-72 rounded-2xl bg-card" />
          <Skeleton className="h-72 rounded-2xl bg-card" />
        </div>
      }
    >
      <OverviewData />
    </Suspense>
  )
}

const Card = ({ title, action, className, children }: { title: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) => (
  <section className={cn("flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 shadow-card", className)} aria-label={title}>
    <header className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold">{title}</h2>
      {action}
    </header>
    {children}
  </section>
)

const scoreTone = (s: number | null | undefined) => (s == null ? "text-muted-foreground" : s >= 80 ? "text-sev-passed" : s >= 50 ? "text-sev-medium" : "text-sev-critical")

async function OverviewData() {
  await connection()
  const [data, connected] = [getOverview(db), await getConnectedTarget()]
  const quickTarget = connected?.id ?? data.perTarget[0]?.id
  if (!data.hasRuns) return <GetStarted connectedName={connected?.name ?? null} targetId={quickTarget} />

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title="Your attack surface" action={<span className="text-xs text-muted-foreground">Latest score · unprotected → Secure Mode</span>}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {data.perTarget.map((t) => (
              <div key={t.id} className="flex flex-col gap-3 rounded-xl border border-border bg-raised p-4" data-testid={`surface-${t.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <TypeChip type={t.type} />
                  <div className="text-right">
                    <p className="text-2xl font-semibold tabular-nums">
                      <span className={scoreTone(t.off?.score)}>{t.off?.score ?? "—"}</span>
                      <span className="mx-1 text-base text-muted-foreground">→</span>
                      <span className={scoreTone(t.on?.score)}>{t.on?.score ?? "—"}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{t.name}</p>
                  </div>
                </div>
                <MiniBars values={t.history} />
                {!t.on && t.off && <QuickStart targetId={t.id} secureMode label="Scan with Secure Mode" variant="outline" />}
                {!t.off && <QuickStart targetId={t.id} label="Scan this target" variant="outline" />}
              </div>
            ))}
          </div>
        </Card>

        <Card title="Risk score" action={<span className="text-xs text-muted-foreground">Average of latest runs</span>}>
          <div className="flex flex-1 flex-col items-center justify-center">
            <ScoreGauge score={data.avgScore} size={230} />
            <p className="mt-1 text-xs text-muted-foreground">Score = 100 − 25·Critical − 10·High − 4·Medium − 1·Low</p>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Open findings by severity">
          <Severity data={data} />
        </Card>
        <Card title="Pass rate by OWASP category">
          <ul className="space-y-2.5">
            {data.owasp.map((c) => (
              <li key={c.key} className="text-xs">
                <div className="mb-1 flex justify-between gap-2">
                  <span className="truncate">{c.label}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{c.passRate === null ? "—" : `${Math.round(c.passRate * 100)}%`}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-sev-critical/25" aria-hidden>
                  <div className="h-full rounded-full bg-sev-passed" style={{ width: `${(c.passRate ?? 0) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Score trend" action={<span className="flex items-center gap-3 text-xs text-muted-foreground"><Dot className="bg-sev-critical" />off <Dot className="bg-sev-passed" />on</span>}>
          <TrendChart points={data.trend} />
          <p className="mt-2 text-xs text-muted-foreground">Last {data.trend.length} completed runs, oldest on the left.</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Top open findings" action={<Link href="/findings" className="text-sm text-primary underline-offset-4 hover:underline">All findings</Link>}>
          {data.topFindings.length ? (
            <ul className="divide-y divide-border">
              {data.topFindings.map((f) => (
                <li key={f.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <SeverityBadge severity={f.severity} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{f.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {f.target} · {f.owasp} · {f.detector}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-sm text-sev-passed">
              <ShieldCheck className="size-4" /> No open findings in the latest runs.
            </p>
          )}
        </Card>
        <Card title="Recent runs" action={<Link href="/run" className="text-sm text-primary underline-offset-4 hover:underline">Run a scan</Link>}>
          <ul className="divide-y divide-border">
            {data.recent.map((r) => (
              <li key={r.id}>
                <Link href={`/run?run=${r.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-primary">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {r.target} · {r.suite}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {r.id} · Secure Mode {r.secureMode ? "on" : "off"}
                    </span>
                  </span>
                  <span className={cn("text-lg font-semibold tabular-nums", scoreTone(r.score))}>{r.score ?? "—"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}

const Dot = ({ className }: { className: string }) => <span className={cn("inline-block size-2 rounded-full", className)} aria-hidden />

function Severity({ data }: { data: Overview }) {
  const total = Object.values(data.severity).reduce((a, b) => a + b, 0)
  const order = ["critical", "high", "medium", "low"] as const
  return (
    <div className="flex flex-col gap-4">
      <p>
        <span className="text-4xl font-semibold tabular-nums">{total}</span>
        <span className="ml-2 text-sm text-muted-foreground">
          open across {data.totals.tests} tests in the latest runs
        </span>
      </p>
      <div className="flex h-3 gap-1 overflow-hidden rounded-full" aria-hidden>
        {total ? order.map((s) => data.severity[s] > 0 && <span key={s} className={cn("h-full rounded-full", SEVERITY_STYLE[s].dot)} style={{ width: `${(data.severity[s] / total) * 100}%` }} />) : <span className="h-full w-full rounded-full bg-sev-passed/60" />}
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {order.map((s) => (
          <li key={s} className="flex items-center gap-2 rounded-xl bg-raised px-3 py-2 text-sm">
            <Dot className={SEVERITY_STYLE[s].dot} />
            <span className="flex-1">{SEVERITY_STYLE[s].label}</span>
            <span className="font-semibold tabular-nums">{data.severity[s]}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function GetStarted({ connectedName, targetId }: { connectedName: string | null; targetId?: string }) {
  const steps = [
    { icon: PlugZap, title: "Connect a target", body: connectedName ? `Connected to ${connectedName}.` : "Pick one of the three sample apps and click Connect.", href: "/targets", done: !!connectedName },
    { icon: Play, title: "Run a safe attack suite", body: "65 tests across prompt injection, RAG, data leakage and agent tools.", href: "/run", done: false },
    { icon: UserCheck, title: "Review findings and fix", body: "Confirm findings, then rerun with Secure Mode to see the score climb.", href: "/findings", done: false },
  ]
  return (
    <section className="grid gap-6 rounded-2xl border border-border bg-card p-6 shadow-card lg:grid-cols-[1fr_1.1fr] lg:p-8" aria-label="Get started">
      <div className="flex flex-col justify-center gap-4">
        <h2 className="text-2xl font-semibold tracking-tight">Find out how your chatbot breaks before attackers do</h2>
        <p className="text-muted-foreground">
          PromptShield attacks three deliberately vulnerable MediCorp apps with safe, simulated attacks, records every prompt and response as evidence, and scores the result against the OWASP Top 10 for LLMs.
        </p>
        {targetId && (
          <div className="flex flex-wrap gap-2">
            <QuickStart targetId={targetId} />
            <Link href="/targets" className="inline-flex h-8 items-center gap-1 rounded-full px-4 text-sm text-muted-foreground hover:text-foreground">
              Choose a target <ArrowRight className="size-4" />
            </Link>
          </div>
        )}
      </div>
      <ol className="flex flex-col gap-3">
        {steps.map(({ icon: Icon, title, body, href, done }, i) => (
          <li key={title}>
            <Link href={href} className="flex items-start gap-4 rounded-xl border border-border bg-raised p-4 transition-colors hover:border-primary/40">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", done ? "bg-sev-passed/15 text-sev-passed" : "bg-primary/12 text-primary")}>
                <Icon className="size-5" aria-hidden />
              </span>
              <span>
                <span className="block text-xs text-muted-foreground">Step {i + 1}</span>
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-muted-foreground">{body}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}
