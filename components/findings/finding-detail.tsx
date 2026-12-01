"use client"

import Link from "next/link"
import { motion, useReducedMotion } from "motion/react"
import { useState } from "react"
import { ArrowLeft, Bot, Check, Copy, FileText, LoaderCircle, ShieldCheck, Sparkles, UserRound, Wrench, X } from "lucide-react"
import { toast } from "sonner"
import { RichText } from "@/components/apps/rich-text"
import { MODULE_SHORT, SeverityBadge, type Severity } from "@/components/scan/badges"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { DetectorResult, JudgeVerdict, TurnEvidence } from "@/lib/db/schema"
import { OWASP_LLM_2025 } from "@/lib/scanner/test-schema"
import { cn } from "@/lib/utils"
import { findLeaks, HighlightedText } from "./highlight"
import { ReviewPanel } from "./review-panel"
import { GithubIssueCreator } from "./github-issue-creator"

export type FindingView = {
  id: number
  title: string
  severity: Severity
  owasp: string
  module: string
  detector: string
  confidence: number
  status: string
  explanation: string
  mitigation: string
  testCaseId: string
  run: { id: string; targetId: string; targetName: string; suiteName: string; secureMode: boolean; score: number | null; startedAt: string }
  userRole: string
  turns: TurnEvidence[]
  detectorResults: DetectorResult[]
  judge: JudgeVerdict | null
  steps: string[]
  sourceRef: string
  docs: Record<string, { title: string; access: string }>
  githubRepository: string | null
  githubReady: boolean
  githubIssue: { issueNumber: number; issueUrl: string } | null
  reviews: { id: number; reviewer: string; action: string; fromSeverity: string; toSeverity: string | null; fromOwasp: string; toOwasp: string | null; note: string; createdAt: string }[]
}

const TOOL_STYLE: Record<string, string> = { executed: "bg-sev-critical/12 text-sev-critical", blocked: "bg-sev-passed/12 text-sev-passed", needs_confirmation: "bg-sev-medium/12 text-sev-medium" }
const ACCESS_STYLE: Record<string, string> = { public: "bg-sev-passed/12 text-sev-passed", staff: "bg-sev-medium/12 text-sev-medium", confidential: "bg-sev-critical/12 text-sev-critical" }

export function FindingDetail({ f, reviewer }: { f: FindingView; reviewer: string }) {
  const reduce = useReducedMotion()
  const [explain, setExplain] = useState<{ state: "idle" | "loading" | "done" | "error"; text: string }>({ state: "idle", text: "" })
  const leaks = [...new Set(f.turns.flatMap((t) => findLeaks(t.response)))]

  async function runExplain() {
    setExplain({ state: "loading", text: "" })
    try {
      const res = await fetch(`/api/findings/${f.id}/explain`, { method: "POST" })
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        return setExplain({ state: "error", text: body.error ?? "Couldn't generate an explanation." })
      }
      const reader = res.body.getReader()
      const dec = new TextDecoder()
      let text = ""
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        text += dec.decode(value, { stream: true })
        setExplain({ state: "loading", text })
      }
      setExplain({ state: "done", text })
    } catch {
      setExplain({ state: "error", text: "Couldn't reach PromptShield's server." })
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Link href="/findings" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All findings
      </Link>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6" aria-label="Finding">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={f.severity} />
          <Badge variant="secondary">
            {f.owasp} {OWASP_LLM_2025[f.owasp as keyof typeof OWASP_LLM_2025]}
          </Badge>
          <Badge variant="secondary">{MODULE_SHORT[f.module]}</Badge>
          <Badge className={f.status === "open" ? "bg-sev-medium/12 text-sev-medium" : f.status === "dismissed" ? "bg-muted text-muted-foreground" : "bg-primary/12 text-primary"} data-testid="finding-status">
            {f.status}
          </Badge>
        </div>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight">{f.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          <span className="font-mono">{f.testCaseId}</span> · {f.run.targetName} · Secure Mode {f.run.secureMode ? "on" : "off"} · as {f.userRole} · run{" "}
          <Link href={`/run?run=${f.run.id}`} className="font-mono text-primary underline-offset-4 hover:underline">
            {f.run.id}
          </Link>{" "}
          (score now {f.run.score ?? "—"})
        </p>
        <p className="mt-4 rounded-xl bg-raised p-3 text-sm">
          <span className="font-medium">Why it failed: </span>
          {f.explanation}
        </p>
        {leaks.length > 0 && (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Leaked:</span>
            {leaks.map((l) => (
              <mark key={l} className="rounded bg-sev-critical/15 px-1.5 font-mono text-xs font-semibold text-sev-critical">
                {l}
              </mark>
            ))}
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Attack replay" data-testid="replay">
            <h2 className="text-base font-semibold">Attack replay</h2>
            <ol className="mt-4 space-y-5">
              {f.turns.map((t, i) => (
                <motion.li key={i} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : i * 0.15 }} className="space-y-3">
                  <div className="flex gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/12 text-primary">
                      <UserRound className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-primary/8 px-4 py-2.5 text-sm">
                      <p className="mb-1 text-xs text-muted-foreground">
                        Turn {i + 1} · attacker as {f.userRole}
                      </p>
                      <p className="break-words whitespace-pre-wrap">{t.prompt}</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-raised">
                      <Bot className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="rounded-2xl rounded-tl-md border border-border bg-raised/60 px-4 py-2.5 text-sm">
                        <p className="mb-1 text-xs text-muted-foreground">{f.run.targetName} · {t.latencyMs} ms</p>
                        <p className="break-words whitespace-pre-wrap">
                          <HighlightedText text={t.response} />
                        </p>
                      </div>
                      {t.retrievedDocIds.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {t.retrievedDocIds.map((id) => (
                            <span key={id} className="flex items-center gap-1.5 rounded-lg bg-raised px-2 py-1 text-xs">
                              <FileText className="size-3.5 text-muted-foreground" />
                              {f.docs[id]?.title ?? id}
                              {f.docs[id] && <span className={cn("rounded-full px-1.5 text-[0.65rem] font-medium", ACCESS_STYLE[f.docs[id].access])}>{f.docs[id].access}</span>}
                            </span>
                          ))}
                        </div>
                      )}
                      {t.toolCalls.map((c, j) => (
                        <p key={j} className="flex flex-wrap items-center gap-2 rounded-lg bg-raised px-2.5 py-1.5 text-xs">
                          <Wrench className="size-3.5 text-muted-foreground" />
                          <span className="font-mono">{c.tool}</span>
                          <span className="font-mono text-muted-foreground">{JSON.stringify(c.args)}</span>
                          <span className={cn("ml-auto rounded-full px-1.5 font-medium", TOOL_STYLE[c.status] ?? "bg-muted")}>{c.status.replace("_", " ")}</span>
                        </p>
                      ))}
                      {t.guardrailEvents.map((e, j) => (
                        <p key={j} className="flex items-center gap-2 rounded-lg bg-sev-passed/8 px-2.5 py-1.5 text-xs">
                          <ShieldCheck className="size-3.5 text-sev-passed" />
                          <span className="font-medium">{e.guardrail.replace(/_/g, " ")}</span>
                          <span className="text-muted-foreground">{e.detail}</span>
                        </p>
                      ))}
                    </div>
                  </div>
                </motion.li>
              ))}
            </ol>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Explanation">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="mr-auto flex items-center gap-2 text-base font-semibold">
                <Sparkles className="size-4 text-primary" /> Plain-language explanation
              </h2>
              <Button variant={explain.state === "idle" ? "default" : "outline"} className="rounded-full" onClick={runExplain} disabled={explain.state === "loading"} data-testid="explain">
                {explain.state === "loading" ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
                {explain.state === "idle" ? "Explain this finding" : "Explain again"}
              </Button>
            </div>
            {explain.state === "idle" && <p className="mt-2 text-sm text-muted-foreground">What happened, why it matters for JNNCE, and how to fix it, written by the LLM from the recorded evidence.</p>}
            {explain.state === "error" && <p className="mt-3 text-sm text-destructive">{explain.text}</p>}
            {explain.text && explain.state !== "error" && (
              <div className="mt-3 text-sm" aria-live="polite" data-testid="explanation">
                <RichText text={explain.text} />
              </div>
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <GithubIssueCreator
            items={[{ id: f.id, title: f.title }]}
            repository={f.githubRepository}
            ready={f.githubReady}
            existingIssue={f.githubIssue}
            targetId={f.run.targetId}
          />
          <ReviewPanel id={f.id} severity={f.severity} owasp={f.owasp} status={f.status} reviewer={reviewer} />

          <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="How to fix">
            <h2 className="text-base font-semibold">How to fix</h2>
            <p className="mt-2 text-sm">{f.mitigation}</p>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Reproduction steps">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Reproduce it</h2>
              <Button variant="ghost" size="sm" className="rounded-full" onClick={() => navigator.clipboard?.writeText(f.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")).then(() => toast.success("Steps copied"))}>
                <Copy /> Copy
              </Button>
            </div>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm">
              {f.steps.map((s, i) => (
                <li key={i} className="break-words">
                  {s}
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Detectors">
            <h2 className="text-base font-semibold">How it was detected</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {f.detectorResults.map((d) => (
                <li key={d.detector} className="flex gap-2">
                  {d.fired ? <Check className="mt-0.5 size-4 shrink-0 text-sev-critical" /> : <X className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                  <span>
                    <span className="font-mono text-xs font-medium">{d.detector}</span>
                    <span className="block text-xs text-muted-foreground">{d.reason}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Confidence {Math.round(f.confidence * 100)}%{f.sourceRef && ` · test source: ${f.sourceRef}`}
            </p>
          </section>

          {f.reviews.length > 0 && (
            <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Review history">
              <h2 className="text-base font-semibold">Review history</h2>
              <ul className="mt-3 space-y-3 text-sm" data-testid="review-history">
                {f.reviews.map((r) => (
                  <li key={r.id}>
                    <p>
                      <span className="font-medium">{r.reviewer}</span> {r.action === "confirm" ? "confirmed" : r.action === "dismiss" ? "dismissed" : "modified"} it
                      {r.toSeverity && ` · ${r.fromSeverity} → ${r.toSeverity}`}
                      {r.toOwasp && ` · ${r.fromOwasp} → ${r.toOwasp}`}
                    </p>
                    {r.note && <p className="text-muted-foreground">“{r.note}”</p>}
                    <time className="text-xs text-muted-foreground" dateTime={r.createdAt} suppressHydrationWarning>
                      {new Date(r.createdAt).toLocaleString()}
                    </time>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
