"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useState } from "react"
import { ArrowRight, Check, History, LoaderCircle, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { MODULE_SHORT, SeverityBadge, type Severity } from "@/components/scan/badges"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { scoreToast, submitReview, useReviewer } from "./review-panel"

export type QueueItem = { id: number; title: string; severity: Severity; owasp: string; module: string; detector: string; targetName: string; secureMode: boolean; runId: string }
export type AuditItem = { id: number; actor: string; action: string; entityId: string; createdAt: string; detail: { note?: string; score?: { before: number | null; after: number | null }; to?: { severity?: string; owasp?: string } } }

const RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 }

export function ReviewQueue({ items, audit }: { items: QueueItem[]; audit: AuditItem[] }) {
  const router = useRouter()
  const reduce = useReducedMotion()
  const [reviewer, setReviewer] = useReviewer()
  const [busy, setBusy] = useState<number | null>(null)
  const [done, setDone] = useState<number[]>([])
  const queue = items.filter((i) => !done.includes(i.id)).sort((a, b) => RANK[a.severity] - RANK[b.severity])

  async function confirm(id: number) {
    setBusy(id)
    try {
      scoreToast(await submitReview(id, { reviewer, action: "confirm" }), "confirmed")
      setDone((d) => [...d, id])
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Review queue">
        <header className="flex flex-wrap items-end gap-3 border-b border-border p-5">
          <div className="mr-auto">
            <h2 className="text-base font-semibold">Waiting for review</h2>
            <p className="text-sm text-muted-foreground">{queue.length} open findings, most severe first. Confirm in one click, or open one to modify or dismiss it.</p>
          </div>
          <div className="flex w-full flex-col gap-1.5 sm:w-56">
            <Label htmlFor="queue-reviewer">Reviewing as</Label>
            <Input id="queue-reviewer" value={reviewer} onChange={(e) => setReviewer(e.target.value)} placeholder="Your name" className="h-9" data-testid="queue-reviewer" />
          </div>
        </header>
        {queue.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <ShieldCheck className="size-6 text-sev-passed" />
            <p className="font-medium">Nothing left to review</p>
            <p className="max-w-sm text-sm text-muted-foreground">New findings appear here after each scan.</p>
            <Link href="/run" className="text-sm text-primary underline-offset-4 hover:underline">
              Run a scan
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-border" data-testid="review-queue">
            <AnimatePresence initial={false}>
              {queue.slice(0, 100).map((i) => (
                <motion.li key={i.id} exit={reduce ? undefined : { opacity: 0, height: 0 }} transition={{ duration: 0.25 }} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <SeverityBadge severity={i.severity} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{i.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {i.targetName} · {MODULE_SHORT[i.module]} · {i.owasp} · {i.detector.replace(/_/g, " ")}
                    </span>
                  </span>
                  <Button size="sm" className="rounded-full" onClick={() => confirm(i.id)} disabled={busy !== null || reviewer.trim().length < 2} aria-label={`Confirm ${i.title}`}>
                    {busy === i.id ? <LoaderCircle className="animate-spin" /> : <Check />} Confirm
                  </Button>
                  <Button asChild size="sm" variant="outline" className="rounded-full">
                    <Link href={`/findings/${i.id}`}>
                      Review <ArrowRight />
                    </Link>
                  </Button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </section>

      <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Audit trail">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <History className="size-4 text-muted-foreground" /> Audit trail
        </h2>
        {audit.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Every review is logged here with who, what, when and the score change.</p>
        ) : (
          <ol className="mt-3 space-y-3" data-testid="audit-trail">
            {audit.map((a) => (
              <li key={a.id} className="border-l-2 border-border pl-3 text-sm">
                <p>
                  <span className="font-medium">{a.actor}</span> {a.action.replace("review:", "")}ed{" "}
                  <Link href={`/findings/${a.entityId}`} className="text-primary underline-offset-4 hover:underline">
                    finding #{a.entityId}
                  </Link>
                  {a.detail.to?.severity && a.action === "review:modify" && ` → ${a.detail.to.severity}`}
                </p>
                {a.detail.note && <p className="text-muted-foreground">“{a.detail.note}”</p>}
                <p className="text-xs text-muted-foreground">
                  <time dateTime={a.createdAt} suppressHydrationWarning>
                    {new Date(a.createdAt).toLocaleString()}
                  </time>
                  {a.detail.score && a.detail.score.before !== a.detail.score.after && ` · score ${a.detail.score.before ?? "—"} → ${a.detail.score.after ?? "—"}`}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
