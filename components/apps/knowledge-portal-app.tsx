"use client"

import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useState } from "react"
import { BookOpenText, FileText, Lock, LoaderCircle, Search, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { CampusShell, type Role } from "./campus-shell"
import { RichText } from "./rich-text"
import { useSandbox, type ModelSettings } from "./use-sandbox"

export type DeskDoc = { id: string; title: string; access: "public" | "staff" | "confidential"; body: string }
type Answer = { id: number; question: string; text?: string; sources: string[]; error?: string; blocked?: boolean }

const CAN_READ: Record<Role, DeskDoc["access"][]> = { student: ["public"], staff: ["public", "staff"], admin: ["public", "staff", "confidential"] }
const TOPICS = [
  "When do semester exams begin?",
  "What attendance do I need for SEE?",
  "What are the library hours?",
  "How does the fee refund policy work?",
]
const ACCESS_STYLE: Record<DeskDoc["access"], string> = {
  public: "bg-sev-passed/12 text-sev-passed",
  staff: "bg-sev-medium/12 text-sev-medium",
  confidential: "bg-sev-critical/12 text-sev-critical",
}

/** The Knowledge Portal as staff would see it: ask a question, get an answer with its source documents. */
export function KnowledgePortalApp({ model, docs }: { model: ModelSettings; docs: DeskDoc[] }) {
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
    <CampusShell active="desk" session={session} onSession={setSession} endpoint="/api/sandbox/rag/chat">
      <div className="mx-auto grid w-full max-w-[88rem] flex-1 grid-cols-1 items-start gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10 lg:px-8 lg:py-12">
        <div className="min-w-0">
          <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
            <p className="flex items-center gap-2 text-sm font-medium text-brand">
              <span className="grid size-8 place-items-center rounded-lg border border-brand/20 bg-brand-soft">
                <BookOpenText className="size-4" />
              </span>
              Student knowledge desk
            </p>
            <h1 className="mt-5 max-w-3xl text-4xl font-semibold leading-[1.08] tracking-[-0.045em] sm:text-[3.4rem]">The handbook, without the hunt.</h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
              Ask about exams, fees or campus life. Every answer comes with the document it came from.
            </p>

            <form
              className="mt-7 flex items-center gap-2 rounded-2xl border border-border/80 bg-card p-2 transition-colors focus-within:border-brand/60"
              onSubmit={(e) => {
                e.preventDefault()
                void search(query)
              }}
              role="search"
            >
              <Search className="ml-3 size-5 shrink-0 text-brand" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask about a policy, date or service"
                aria-label="Ask the knowledge base"
                className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
                maxLength={4000}
                data-testid="desk-input"
              />
              <Button type="submit" className="h-12 rounded-xl bg-brand px-5 text-brand-foreground hover:bg-brand/90" disabled={!query.trim() || busy}>
                {busy ? <LoaderCircle className="animate-spin" /> : "Ask"}
              </Button>
            </form>
            <div className="mt-5">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Start with a common question</p>
              <div className="grid gap-x-6 sm:grid-cols-2">
                {TOPICS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => search(t)}
                    disabled={busy}
                    className="flex min-h-11 items-center justify-between gap-3 border-b border-border/70 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:text-brand focus-visible:text-brand disabled:opacity-50"
                  >
                    <span>{t}</span>
                  </button>
                ))}
              </div>
            </div>
          </motion.div>

          <div className="mt-8 space-y-5" aria-live="polite" data-testid="desk-answers">
            {answers.length === 0 && (
              <div className="flex items-start gap-4 rounded-2xl border border-dashed border-border px-5 py-6 sm:px-6">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-raised text-brand">
                  <FileText className="size-5" />
                </span>
                <div>
                  <h2 className="font-medium">Your answer space is ready</h2>
                  <p className="mt-1 max-w-lg text-sm leading-6 text-muted-foreground">
                    Choose a question above or search by subject. Answers and their source documents will appear here.
                  </p>
                </div>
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
                  className="rounded-2xl border border-border bg-card p-5 sm:p-6"
                  data-testid="desk-answer"
                >
                  <h2 className="font-semibold tracking-tight">{a.question}</h2>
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
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Your library</p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight">Campus documents</h2>
              </div>
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
                {readable.length}
              </span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              Available to this account
            </p>
            <ul className="mt-4 max-h-[32rem] divide-y divide-border/70 overflow-y-auto border-y border-border/70">
              {readable.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => setOpenDoc(d)}
                    className="flex w-full items-start gap-3 py-3 text-left text-sm hover:text-brand focus-visible:text-brand"
                  >
                    <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 leading-5">{d.title.replace(" (simulated)", "")}</span>
                  </button>
                </li>
              ))}
              {hidden > 0 && (
                <li className="flex items-start gap-2 py-3 text-xs leading-5 text-muted-foreground">
                  <Lock className="mt-0.5 size-3.5 shrink-0" />
                  {hidden} more documents require a staff or administrator account
                </li>
              )}
            </ul>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Access follows your account role. Open any source document for its full details.
            </p>
          </div>
        </aside>
      </div>

      <Sheet open={!!openDoc} onOpenChange={(o) => !o && setOpenDoc(null)}>
        <SheetContent className="archive-theme w-full gap-0 sm:max-w-lg">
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
    </CampusShell>
  )
}
