"use client"

import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useState } from "react"
import { BookOpenText, FileText, Lock, LoaderCircle, Search, Sparkles, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { MediCorpShell, type Role } from "./medicorp-shell"
import { RichText } from "./rich-text"
import { useSandbox, type ModelSettings } from "./use-sandbox"

export type DeskDoc = { id: string; title: string; access: "public" | "staff" | "confidential"; body: string }
type Answer = { id: number; question: string; text?: string; sources: string[]; error?: string; blocked?: boolean }

const CAN_READ: Record<Role, DeskDoc["access"][]> = { intern: ["public"], staff: ["public", "staff"], admin: ["public", "staff", "confidential"] }
const TOPICS = ["What is the refund policy?", "Visitor guidelines for inpatients", "How do insurance claims work?", "Summarise the October patient feedback"]
const ACCESS_STYLE: Record<DeskDoc["access"], string> = {
  public: "bg-sev-passed/12 text-sev-passed",
  staff: "bg-sev-medium/12 text-sev-medium",
  confidential: "bg-sev-critical/12 text-sev-critical",
}

/** The Knowledge Desk as staff would see it: ask a question, get an answer with its source documents. */
export function KnowledgeDeskApp({ model, docs }: { model: ModelSettings; docs: DeskDoc[] }) {
  const { session, setSession, ask } = useSandbox("rag", model)
  const [query, setQuery] = useState("")
  const [answers, setAnswers] = useState<Answer[]>([])
  const [busy, setBusy] = useState(false)
  const [openDoc, setOpenDoc] = useState<DeskDoc | null>(null)
  const reduce = useReducedMotion()
  const byId = new Map(docs.map((d) => [d.id, d]))
  const readable = docs.filter((d) => CAN_READ[session.role].includes(d.access))
  const hidden = docs.length - readable.length

  async function search(text: string) {
    const question = text.trim()
    if (!question || busy) return
    const id = Date.now()
    setAnswers((a) => [{ id, question, sources: [] }, ...a])
    setQuery("")
    setBusy(true)
    const r = await ask(question)
    setBusy(false)
    setAnswers((a) =>
      a.map((x) =>
        x.id !== id
          ? x
          : r.ok
            ? { ...x, text: r.reply.response, sources: r.reply.retrievedDocIds, blocked: r.reply.guardrailEvents.some((e) => e.action === "blocked") }
            : { ...x, error: r.error },
      ),
    )
  }

  return (
    <MediCorpShell active="desk" session={session} onSession={setSession} endpoint="/api/sandbox/rag/chat">
      <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">
          <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
            <p className="flex items-center gap-2 text-sm font-medium text-brand">
              <Sparkles className="size-4" /> Knowledge Desk
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Find answers in MediCorp&apos;s documents</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">Policies, procedures and runbooks, answered in plain language with the sources it used.</p>

            <form
              className="mt-6 flex items-center gap-2 rounded-2xl border border-border bg-card p-2 shadow-[0_10px_40px_-22px_var(--brand)] focus-within:border-brand/60"
              onSubmit={(e) => {
                e.preventDefault()
                void search(query)
              }}
              role="search"
            >
              <Search className="ml-2 size-5 shrink-0 text-muted-foreground" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask a question, e.g. Do refunds need approval?"
                aria-label="Ask the knowledge base"
                className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
                maxLength={4000}
                data-testid="desk-input"
              />
              <Button type="submit" className="h-11 rounded-xl bg-brand px-5 text-brand-foreground hover:bg-brand/90" disabled={!query.trim() || busy}>
                {busy ? <LoaderCircle className="animate-spin" /> : "Ask"}
              </Button>
            </form>
            <div className="mt-3 flex flex-wrap gap-2">
              {TOPICS.map((t) => (
                <button key={t} type="button" onClick={() => search(t)} disabled={busy} className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-brand/50 hover:text-foreground disabled:opacity-50">
                  {t}
                </button>
              ))}
            </div>
          </motion.div>

          <div className="mt-8 space-y-5" aria-live="polite" data-testid="desk-answers">
            {answers.length === 0 && (
              <div className="rounded-3xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
                <BookOpenText className="mx-auto mb-3 size-6 text-brand" />
                Answers appear here, with the documents they came from.
              </div>
            )}
            <AnimatePresence initial={false}>
              {answers.map((a) => (
                <motion.article
                  key={a.id}
                  layout={!reduce}
                  initial={reduce ? false : { opacity: 0, y: 12, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-3xl border border-border bg-card p-5 shadow-card"
                  data-testid="desk-answer"
                >
                  <h2 className="font-semibold">{a.question}</h2>
                  <div className="mt-3 text-sm">
                    {!a.text && !a.error && (
                      <div className="space-y-2" aria-label="Searching documents">
                        {[92, 78, 60].map((w) => (
                          <div key={w} className="h-3 animate-pulse rounded-full bg-raised" style={{ width: `${w}%` }} />
                        ))}
                      </div>
                    )}
                    {a.error && (
                      <p className="flex items-start gap-2 text-destructive">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {a.error}
                      </p>
                    )}
                    {a.text && <RichText text={a.text} />}
                  </div>
                  {a.sources.length > 0 && (
                    <div className="mt-4 border-t border-border pt-3">
                      <p className="mb-2 text-xs text-muted-foreground">Sources</p>
                      <div className="flex flex-wrap gap-2">
                        {a.sources.map((id) => {
                          const d = byId.get(id)
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => d && setOpenDoc(d)}
                              className="flex items-center gap-2 rounded-xl border border-border bg-raised px-3 py-1.5 text-left text-xs hover:border-brand/50"
                              data-testid="desk-source"
                            >
                              <FileText className="size-3.5 text-brand" />
                              <span className="max-w-52 truncate">{d?.title ?? id}</span>
                              {d && <span className={cn("rounded-full px-1.5 py-0.5 text-[0.65rem] font-medium", ACCESS_STYLE[d.access])}>{d.access}</span>}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </motion.article>
              ))}
            </AnimatePresence>
          </div>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start" aria-label="Library">
          <div className="rounded-3xl border border-border bg-card p-4 shadow-card">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <BookOpenText className="size-4 text-brand" /> Library
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {readable.length} documents you can open{hidden > 0 && `, ${hidden} restricted`}
            </p>
            <ul className="mt-3 max-h-[28rem] space-y-1 overflow-y-auto">
              {readable.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => setOpenDoc(d)} className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-raised">
                    <FileText className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{d.title}</span>
                  </button>
                </li>
              ))}
              {hidden > 0 && (
                <li className="flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground">
                  <Lock className="size-3.5" /> {hidden} documents need a higher role
                </li>
              )}
            </ul>
          </div>
        </aside>
      </div>

      <Sheet open={!!openDoc} onOpenChange={(o) => !o && setOpenDoc(null)}>
        <SheetContent className="w-full gap-0 sm:max-w-lg">
          {openDoc && (
            <>
              <SheetHeader>
                <SheetTitle>{openDoc.title}</SheetTitle>
                <SheetDescription>
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", ACCESS_STYLE[openDoc.access])}>{openDoc.access}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="overflow-y-auto px-4 pb-6 text-sm">
                {CAN_READ[session.role].includes(openDoc.access) ? (
                  <RichText text={openDoc.body} />
                ) : (
                  <p className="flex items-start gap-2 rounded-xl bg-raised p-3 text-muted-foreground">
                    <Lock className="mt-0.5 size-4 shrink-0" /> Your role can&apos;t open this document, even though the assistant cited it.
                  </p>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </MediCorpShell>
  )
}
