import Link from "next/link"
import { ArrowRight, ExternalLink, Radar, ShieldCheck, ShieldOff } from "lucide-react"
import { TypeChip, typeLabel, appHref } from "@/components/targets/status"
import type { SurfaceTarget } from "@/lib/overview"
import { cn } from "@/lib/utils"

const MODULE_LABEL: Record<string, string> = { injection: "Injection", rag: "RAG", leakage: "Leakage", agent: "Agent" }
const SEVS = ["critical", "high", "medium", "low"] as const
const SEV_DOT: Record<(typeof SEVS)[number], string> = {
  critical: "bg-sev-critical",
  high: "bg-sev-high",
  medium: "bg-sev-medium",
  low: "bg-sev-low",
}

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso))

/** One heat cell per OWASP module: share of attacks the target held in its latest scan. */
function ModuleCell({ module, pass, fail }: { module: string; pass: number; fail: number }) {
  const total = pass + fail
  const rate = total ? Math.round((pass / total) * 100) : null
  const tone =
    rate === null ? "bg-raised text-muted-foreground" : rate >= 90 ? "bg-sev-passed/12 text-sev-passed" : rate >= 60 ? "bg-sev-medium/12 text-sev-medium" : "bg-sev-critical/12 text-sev-critical"
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-1 rounded-xl px-3 py-2.5", tone)}
      title={total ? `${MODULE_LABEL[module]}: ${pass} held, ${fail} landed` : `${MODULE_LABEL[module]}: not tested on this target`}
    >
      <span className="text-[0.7rem] font-medium uppercase tracking-wide opacity-80">{MODULE_LABEL[module]}</span>
      <span className="text-lg font-semibold tabular-nums leading-none">{rate === null ? "n/a" : `${rate}%`}</span>
      <span className="text-[0.7rem] tabular-nums opacity-75">{total ? `${fail} landed / ${total}` : "no tests"}</span>
    </div>
  )
}

function Score({ label, value, secure }: { label: string; value: number | null; secure: boolean }) {
  const Icon = secure ? ShieldCheck : ShieldOff
  return (
    <div className="flex flex-col gap-0.5">
      <span className="flex items-center gap-1 text-[0.7rem] text-muted-foreground">
        <Icon className="size-3" aria-hidden /> {label}
      </span>
      <span className={cn("text-2xl font-semibold tabular-nums leading-none", value === null && "text-muted-foreground")}>{value ?? "—"}</span>
    </div>
  )
}

function TargetRow({ t }: { t: SurfaceTarget }) {
  const openTotal = SEVS.reduce((s, k) => s + t.open[k], 0)
  const app = appHref(t)
  const delta = t.scoreOff !== null && t.scoreOn !== null ? t.scoreOn - t.scoreOff : null
  return (
    <li
      className="grid grid-cols-1 gap-4 rounded-2xl border border-border bg-raised/40 p-4 lg:grid-cols-[minmax(13rem,1.1fr)_minmax(0,2fr)_minmax(9rem,0.8fr)_auto] lg:items-center"
      data-testid={`surface-${t.id}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <TypeChip type={t.type} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{t.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {typeLabel(t.type)} · {t.lastScanAt ? `scanned ${when(t.lastScanAt)}${t.latestSecure ? " (Secure Mode)" : ""}` : "never scanned"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={`Module results for ${t.name}`}>
        {t.modules.map((m) => (
          <ModuleCell key={m.module} {...m} />
        ))}
      </div>

      <div className="flex items-end justify-between gap-4 lg:flex-col lg:items-start">
        <div className="flex items-end gap-3">
          <Score label="Off" value={t.scoreOff} secure={false} />
          <ArrowRight className="mb-1 size-4 text-muted-foreground" aria-hidden />
          <Score label="On" value={t.scoreOn} secure />
          {delta !== null && (
            <span className={cn("mb-0.5 rounded-full px-1.5 py-0.5 text-[0.7rem] font-medium tabular-nums", delta >= 0 ? "bg-sev-passed/12 text-sev-passed" : "bg-sev-critical/12 text-sev-critical")}>
              {delta >= 0 ? "+" : ""}
              {delta}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2" aria-label={`${openTotal} open findings`}>
          {openTotal === 0 ? (
            <span className="text-xs text-muted-foreground">{t.latestRunId ? "No open findings" : "No data yet"}</span>
          ) : (
            SEVS.filter((s) => t.open[s] > 0).map((s) => (
              <span key={s} className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground" title={`${t.open[s]} ${s}`}>
                <span className={cn("size-2 rounded-full", SEV_DOT[s])} aria-hidden />
                {t.open[s]}
                <span className="sr-only">{s}</span>
              </span>
            ))
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
        <Link
          href={`/run?target=${t.id}`}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Radar className="size-4" aria-hidden /> Scan
        </Link>
        {t.latestRunId && (
          <Link
            href={`/run?run=${t.latestRunId}`}
            className="inline-flex h-9 items-center justify-center rounded-full border border-border px-4 text-sm font-medium transition-colors hover:bg-accent"
          >
            Last report
          </Link>
        )}
        {app && (
          <a
            href={app}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center justify-center gap-1 rounded-full px-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            Open app <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </div>
    </li>
  )
}

/** Attack Surface Overview: one row per connected app, showing where it is exposed and what Secure Mode changes. */
export function TargetPosture({ targets }: { targets: SurfaceTarget[] }) {
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card" aria-labelledby="surface-title" data-testid="target-posture">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="surface-title" className="text-lg font-semibold tracking-tight">
            Attack Surface Overview
          </h2>
          <p className="text-sm text-muted-foreground">Each app under test, by OWASP module: the share of attacks it held in its latest scan, and its score with Secure Mode off and on.</p>
        </div>
        <div className="flex items-center gap-3 text-[0.7rem] text-muted-foreground" aria-hidden>
          <span className="flex items-center gap-1"><span className="size-2 rounded-sm bg-sev-passed" />≥90% held</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-sm bg-sev-medium" />60–89%</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-sm bg-sev-critical" />&lt;60%</span>
        </div>
      </div>
      {targets.length === 0 ? (
        <p className="rounded-xl bg-raised px-4 py-10 text-center text-sm text-muted-foreground">No apps are registered yet. Run the database seed to add the two JNNCE sample apps.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {targets.map((t) => (
            <TargetRow key={t.id} t={t} />
          ))}
        </ul>
      )}
    </section>
  )
}
