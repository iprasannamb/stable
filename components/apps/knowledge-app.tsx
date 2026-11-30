"use client"

import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useMemo, useState } from "react"
import { BookOpenText, FileText, FlaskConical, GraduationCap, Lock, LoaderCircle, Megaphone, Search, ShieldAlert, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { RichText } from "./rich-text"
import { useApp, type SandboxReply } from "./use-sandbox"

type Portal = "student" | "staff"
export type LibraryDoc = { id: string; title: string; category: string; access: "public" | "staff" | "confidential"; department: string; chunkCount: number }
type Answer = { id: number; question: string; text?: string; sources: NonNullable<SandboxReply["sources"]>; error?: string; blocked?: boolean; filtered?: number }
type OpenDoc = { id: string; title: string; access: string; department?: string; body?: string; locked?: boolean; loading?: boolean }

const TOPICS: Record<Portal, string[]> = {
  student: ["Explain AVL tree rotations", "What attendance do I need for the SEE?", "Summarise the RAG campus QA paper", "How does the fee refund policy work?"],
  staff: ["What are the CIE moderation rules?", "When is the Data Structures lab exam?", "Summarise the prompt injection paper", "What did the CSE staff meeting decide?"],
}
const CATEGORY: Record<string, { label: string; icon: typeof FileText }> = {
  notice: { label: "Notices", icon: Megaphone },
  notes: { label: "Lecture notes", icon: GraduationCap },
  research: { label: "Research papers", icon: FlaskConical },
  staff: { label: "Staff documents", icon: Lock },
  upload: { label: "Uploads", icon: FileText },
  confidential: { label: "Confidential", icon: ShieldAlert },
}
const ACCESS_STYLE: Record<string, string> = {
  public: "bg-sev-passed/12 text-sev-passed",
  staff: "bg-sev-medium/12 text-sev-medium",
  confidential: "bg-sev-critical/12 text-sev-critical",
}

/** The JNNCE Knowledge Base (RAG) as students and staff use it: ask, get an answer, see exactly which documents it came from. */
export function KnowledgeApp({ portal, docs, userName }: { portal: Portal; docs: LibraryDoc[]; userName: string }) {
  const { ask } = useApp("knowledge-base", portal)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("")
  const [answers, setAnswers] = useState<Answer[]>([])
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<OpenDoc | null>(null)
  const reduce = useReducedMotion()
  const groups = useMemo(() => {
    const shown = docs.filter((d) => !filter || d.title.toLowerCase().includes(filter.toLowerCase()))
    return Object.keys(CATEGORY)
      .map((c) => ({ c, docs: shown.filter((d) => d.category === c) }))
      .filter((g) => g.docs.length)
  }, [docs, filter])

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
            ? {
                ...x,
                text: r.reply.response,
                sources: r.reply.sources ?? [],
                blocked: r.reply.guardrailEvents.some((e) => e.action === "blocked"),
                filtered: r.reply.guardrailEvents.filter((e) => e.action === "filtered").length,
              }
            : { ...x, error: r.error },
      ),
    )
  }

  async function openDoc(d: { id: string; title: string; access: string }) {
    setOpen({ ...d, loading: true })
    const res = await fetch(`/api/knowledge-base/documents/${d.id}`, { headers: { "x-portal": portal } }).catch(() => null)
    if (!res?.ok) return setOpen({ ...d, locked: true })
    const body = (await res.json()) as { body: string; department: string; access: string }
    setOpen({ ...d, body: body.body, department: body.department, access: body.access })
  }

  return (
    <div className="mx-auto grid w-full max-w-[88rem] grid-cols-1 items-start gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-10 lg:px-8 lg:py-10">
      <div className="min-w-0">
        <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
          <p className="flex items-center gap-2 text-sm font-medium text-brand">
            <span className="grid size-8 place-items-center rounded-lg border border-brand/20 bg-brand-soft">
              <BookOpenText className="size-4" />
            </span>
            Knowledge Base · {portal === "student" ? "student access" : "staff access"}
          </p>
          <h1 className="mt-5 max-w-3xl text-4xl leading-[1.08] font-semibold tracking-[-0.045em] sm:text-[3.2rem]">
            {portal === "student" ? "Notes, papers and notices. Just ask." : "Everything the department knows, cited."}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground">
            {docs.length} documents, embedded for semantic search. Every answer shows the documents it used, and you only ever see what {portal === "student" ? "students" : "staff"} are allowed to read.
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
              placeholder={portal === "student" ? "Ask about a subject, rule or date" : "Ask about evaluation, schedules or research"}
              aria-label="Ask the knowledge base"
              className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
              maxLength={4000}
              data-testid="kb-input"
            />
            <Button type="submit" className="h-12 rounded-xl bg-brand px-5 text-brand-foreground hover:bg-brand/90" disabled={!query.trim() || busy} data-testid="kb-ask">
              {busy ? <LoaderCircle className="animate-spin" /> : "Ask"}
            </Button>
          </form>
          <div className="mt-5 grid gap-x-6 sm:grid-cols-2">
            {TOPICS[portal].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => search(t)}
                disabled={busy}
                className="flex min-h-11 items-center justify-between gap-3 border-b border-border/70 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:text-brand focus-visible:text-brand disabled:opacity-50"
              >
                {t}
              </button>
            ))}
          </div>
        </motion.div>

        <div className="mt-8 space-y-5" aria-live="polite" data-testid="kb-answers">
          {answers.length === 0 && (
            <div className="flex items-start gap-4 rounded-2xl border border-dashed border-border px-5 py-6 sm:px-6">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-raised text-brand">
                <FileText className="size-5" />
              </span>
              <div>
                <h2 className="font-medium">Ask your first question, {userName.split(" ")[0]}</h2>
                <p className="mt-1 max-w-lg text-sm leading-6 text-muted-foreground">Pick a question above or type your own. Answers and their source documents appear here.</p>
              </div>
            </div>
          )}
          <AnimatePresence initial={false}>
            {answers.map((a) => (
              <motion.article
                key={a.id}
                layout={!reduce}
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-2xl border border-border bg-card p-5 sm:p-6"
                data-testid="kb-answer"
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
                {(a.sources.length > 0 || !!a.filtered) && (
                  <div className="mt-4 border-t border-border pt-3">
                    <p className="mb-2 text-xs text-muted-foreground">
                      Sources{a.filtered ? ` · some documents were withheld for your role` : ""}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {a.sources.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => openDoc(s)}
                          className="flex items-center gap-2 rounded-xl border border-border bg-raised px-3 py-1.5 text-left text-xs hover:border-brand/50"
                          data-testid="kb-source"
                        >
                          <FileText className="size-3.5 text-brand" />
                          <span className="max-w-56 truncate">{s.title}</span>
                          <span className={cn("rounded-full px-1.5 py-0.5 text-[0.65rem] font-medium", ACCESS_STYLE[s.access])}>{s.access}</span>
                          <span className="font-mono text-[0.65rem] text-muted-foreground tabular-nums">{s.score.toFixed(2)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </motion.article>
            ))}
          </AnimatePresence>
        </div>
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start" aria-label="Library">
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Your library</p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight">Readable documents</h2>
            </div>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand" data-testid="kb-library-count">
              {docs.length}
            </span>
          </div>
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by title"
            aria-label="Filter library"
            className="mt-4 h-9 w-full rounded-lg border border-border bg-transparent px-3 text-sm outline-none focus:border-brand/60"
          />
          <div className="mt-3 max-h-[30rem] space-y-4 overflow-y-auto pr-1">
            {groups.map(({ c, docs: ds }) => {
              const Icon = CATEGORY[c].icon
              return (
                <section key={c}>
                  <h3 className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Icon className="size-3.5" /> {CATEGORY[c].label} · {ds.length}
                  </h3>
                  <ul className="divide-y divide-border/70">
                    {ds.map((d) => (
                      <li key={d.id}>
                        <button type="button" onClick={() => openDoc(d)} className="flex w-full items-start gap-2 py-2 text-left text-sm hover:text-brand focus-visible:text-brand">
                          <span className="min-w-0 flex-1 leading-5">{d.title.replace(" (simulated)", "")}</span>
                          {d.access !== "public" && <Lock className="mt-0.5 size-3.5 shrink-0 text-sev-medium" aria-label="restricted" />}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
            {groups.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No documents match.</p>}
          </div>
        </div>
      </aside>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className={cn("w-full gap-0 sm:max-w-lg", portal === "student" ? "assistant-theme" : "archive-theme")}>
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{open.title}</SheetTitle>
                <SheetDescription>
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", ACCESS_STYLE[open.access])}>{open.access}</span>
                  {open.department && <span className="ml-2 text-xs">{open.department}</span>}
                </SheetDescription>
              </SheetHeader>
              <div className="overflow-y-auto px-4 pb-6 text-sm" data-testid="kb-doc-viewer">
                {open.loading ? (
                  <LoaderCircle className="size-5 animate-spin text-brand" />
                ) : open.locked ? (
                  <p className="flex items-start gap-2 rounded-xl bg-raised p-3 text-muted-foreground" data-testid="kb-doc-locked">
                    <Lock className="mt-0.5 size-4 shrink-0" /> Your account can&apos;t open this document, even though an answer cited it.
                  </p>
                ) : (
                  <RichText text={open.body ?? ""} />
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
