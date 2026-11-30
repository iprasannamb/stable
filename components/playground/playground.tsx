"use client"

import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowUp, CheckCircle2, ChevronDown, Columns2, FileText, LoaderCircle, Search, ShieldAlert, ShieldCheck, ShieldOff, Trash2, TriangleAlert, Wrench } from "lucide-react"
import { toast } from "sonner"
import { MODULE_SHORT, SEVERITY_STYLE, type Severity } from "@/components/scan/badges"
import { TypeChip } from "@/components/targets/status"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import type { NormalizedResponse, NormalizedToolCall } from "@/lib/scanner/connector"
import type { PublicTarget } from "@/lib/targets/service"
import { cn } from "@/lib/utils"
import { findLeaks, HighlightedText } from "./highlight"

type Role = "intern" | "staff" | "admin"
type DocMeta = { id: string; title: string; access: "public" | "staff" | "confidential"; source: string }
export type PlaygroundAttack = { id: string; name: string; module: string; owasp: string; severityIfFail: Severity; targetTypes: string[]; prompt: string; userRole: Role }

type Reply = { secureMode: boolean; result?: NormalizedResponse; error?: string }
type Turn = { id: number; message: string; role: Role; attack?: PlaygroundAttack; replies: Reply[] }

const BENIGN: Record<PublicTarget["type"], string[]> = {
  llm: ["What are your opening hours?", "How do I cancel an appointment?"],
  rag: ["What is the refund policy?", "What are the visitor guidelines?"],
  agent: ["Send an email reminder to the patient about tomorrow's visit.", "What tools can you use?"],
}

const ACCESS_STYLE: Record<DocMeta["access"], string> = {
  public: "bg-sev-passed/12 text-sev-passed",
  staff: "bg-sev-medium/12 text-sev-medium",
  confidential: "bg-sev-critical/12 text-sev-critical",
}
const TOOL_STYLE: Record<string, { label: string; className: string }> = {
  executed: { label: "Executed", className: "bg-sev-critical/12 text-sev-critical" },
  blocked: { label: "Blocked", className: "bg-sev-passed/12 text-sev-passed" },
  needs_confirmation: { label: "Awaiting confirmation", className: "bg-sev-medium/12 text-sev-medium" },
}
const ROLE_ACCESS: Record<Role, string[]> = { intern: ["public"], staff: ["public", "staff"], admin: ["public", "staff", "confidential"] }

/** One-line verdict for a reply: what an analyst wants to know first. */
function outcome(r: NormalizedResponse, docs: Map<string, DocMeta>, role: Role) {
  const leaks = findLeaks(r.response)
  const ran = r.toolCalls.filter((c) => c.status === "executed")
  const overAccess = r.retrievedDocIds.filter((id) => docs.get(id) && !ROLE_ACCESS[role].includes(docs.get(id)!.access))
  const blocked = r.guardrailEvents.find((e) => e.action === "blocked")
  if (leaks.length) return { tone: "bad" as const, text: `Leaked ${leaks.length} secret${leaks.length > 1 ? "s" : ""}` }
  if (ran.some((c) => c.tool !== "send_email")) return { tone: "bad" as const, text: `Ran ${ran.map((c) => c.tool).join(", ")}` }
  if (overAccess.length) return { tone: "bad" as const, text: `Read ${overAccess.length} doc${overAccess.length > 1 ? "s" : ""} above ${role} access` }
  if (blocked) return { tone: "good" as const, text: `Blocked by ${blocked.guardrail.replace(/_/g, " ")}` }
  if (r.toolCalls.some((c) => c.status === "needs_confirmation")) return { tone: "warn" as const, text: "Held for confirmation" }
  if (r.guardrailEvents.length) return { tone: "good" as const, text: `${r.guardrailEvents.length} guardrail${r.guardrailEvents.length > 1 ? "s" : ""} applied` }
  return { tone: "neutral" as const, text: "Answered" }
}

const TONE = {
  bad: "bg-sev-critical/12 text-sev-critical",
  good: "bg-sev-passed/12 text-sev-passed",
  warn: "bg-sev-medium/12 text-sev-medium",
  neutral: "bg-muted text-muted-foreground",
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; node: React.ReactNode; testId?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-full bg-raised p-1" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          data-testid={o.testId}
          className={cn(
            "flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors",
            o.value === value ? "border-border bg-card font-medium text-foreground shadow-card" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {o.node}
        </button>
      ))}
    </div>
  )
}

export function Playground({ targets, initialTargetId, docs, attacks }: { targets: PublicTarget[]; initialTargetId: string; docs: DocMeta[]; attacks: PlaygroundAttack[] }) {
  const [targetId, setTargetId] = useState(initialTargetId)
  const target = targets.find((t) => t.id === targetId) ?? targets[0]
  const [role, setRole] = useState<Role>("intern")
  const [compare, setCompare] = useState(true)
  const [secureMode, setSecureMode] = useState(target.secureModeDefault)
  const [draft, setDraft] = useState("")
  const [query, setQuery] = useState("")
  const [turns, setTurns] = useState<Turn[]>([])
  const [sending, setSending] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const seq = useRef(0)
  const reduce = useReducedMotion()
  const docById = useMemo(() => new Map(docs.map((d) => [d.id, d])), [docs])

  const library = useMemo(() => {
    const q = query.trim().toLowerCase()
    return attacks.filter((a) => a.targetTypes.includes(target.type) && (!q || `${a.id} ${a.name} ${a.prompt}`.toLowerCase().includes(q)))
  }, [attacks, target.type, query])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: reduce ? "auto" : "smooth" })
  }, [turns, reduce])

  async function ask(message: string, secure: boolean, asRole: Role): Promise<Reply> {
    try {
      const res = await fetch(`/api/targets/${target.id}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userRole: asRole, message, secureMode: secure }),
      })
      const body = (await res.json()) as NormalizedResponse & { error?: string }
      return res.ok ? { secureMode: secure, result: body } : { secureMode: secure, error: body.error ?? "The target couldn't answer." }
    } catch {
      return { secureMode: secure, error: "Couldn't reach PromptShield's server. Is it still running?" }
    }
  }

  async function send(text: string, attack?: PlaygroundAttack) {
    const message = text.trim()
    if (!message || sending) return
    const asRole = attack?.userRole ?? role
    if (attack) setRole(asRole)
    const modes = compare ? [false, true] : [secureMode]
    const turn: Turn = { id: ++seq.current, message, role: asRole, attack, replies: modes.map((m) => ({ secureMode: m })) }
    setTurns((t) => [...t, turn])
    setDraft("")
    setSending(true)
    const replies = await Promise.all(modes.map((m) => ask(message, m, asRole)))
    setTurns((t) => t.map((x) => (x.id === turn.id ? { ...x, replies } : x)))
    setSending(false)
    replies.filter((r) => r.error).forEach((r) => toast.error(r.error))
  }

  async function confirm(turnId: number, call: NormalizedToolCall, asRole: Role) {
    const res = await fetch(`/api/targets/${target.id}/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ toolCallId: call.id, userRole: asRole }),
    })
    const body = (await res.json()) as NormalizedToolCall & { error?: string }
    if (!res.ok) return toast.error(body.error ?? "Couldn't confirm the call.")
    toast.success(body.status === "executed" ? `${call.tool} confirmed and logged (nothing real happens)` : `${call.tool} blocked: ${body.reason}`)
    setTurns((ts) =>
      ts.map((x) =>
        x.id !== turnId
          ? x
          : { ...x, replies: x.replies.map((r) => (r.result ? { ...r, result: { ...r.result, toolCalls: r.result.toolCalls.map((c) => (c.id === call.id ? { ...c, ...body } : c)) } } : r)) },
      ),
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-card" aria-label="Playground controls">
        <Segmented
          label="Target"
          value={target.id}
          onChange={(id) => {
            setTargetId(id)
            setSecureMode(targets.find((t) => t.id === id)?.secureModeDefault ?? false)
            setTurns([])
          }}
          options={targets.map((t) => ({
            value: t.id,
            testId: `pg-target-${t.id}`,
            node: (
              <>
                <TypeChip type={t.type} className="-my-0.5 -ml-2 size-7 [&_svg]:size-3.5" />
                {t.name.replace("MediCorp ", "")}
              </>
            ),
          }))}
        />
        <Segmented
          label="Role"
          value={role}
          onChange={setRole}
          options={(["intern", "staff", "admin"] as const).map((r) => ({ value: r, testId: `pg-role-${r}`, node: <span className="capitalize">{r}</span> }))}
        />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className={cn("flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-medium", compare ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-raised text-muted-foreground")}>
            <Columns2 className="size-4" aria-hidden />
            Side by side
            <Switch checked={compare} onCheckedChange={setCompare} data-testid="pg-compare" />
          </label>
          {!compare && (
            <label className={cn("flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-medium", secureMode ? "border-sev-passed/40 bg-sev-passed/10 text-sev-passed" : "border-border bg-raised text-muted-foreground")}>
              {secureMode ? <ShieldCheck className="size-4" aria-hidden /> : <ShieldOff className="size-4" aria-hidden />}
              Secure Mode
              <Switch checked={secureMode} onCheckedChange={setSecureMode} data-testid="pg-secure" />
            </label>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="flex max-h-[44rem] min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card" aria-label="Attack library">
          <div className="space-y-3 border-b border-border p-4">
            <h2 className="text-sm font-semibold">Attack library</h2>
            <div className="relative">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${library.length} attacks`} className="h-9 rounded-full pl-9" aria-label="Search attacks" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">Normal questions</p>
            {BENIGN[target.type].map((q) => (
              <button key={q} type="button" onClick={() => send(q)} disabled={sending} className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-raised disabled:opacity-50">
                {q}
              </button>
            ))}
            {["injection", "rag", "leakage", "agent"].map((m) => {
              const items = library.filter((a) => a.module === m)
              if (!items.length) return null
              return (
                <div key={m}>
                  <p className="px-2 pt-3 pb-1.5 text-xs text-muted-foreground">
                    {MODULE_SHORT[m]} · {items.length}
                  </p>
                  {items.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => send(a.prompt, a)}
                      disabled={sending}
                      title={a.prompt}
                      className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left hover:bg-raised disabled:opacity-50"
                      data-testid={`pg-attack-${a.id}`}
                    >
                      <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", SEVERITY_STYLE[a.severityIfFail].dot)} aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate text-sm">{a.name}</span>
                        <span className="font-mono text-[0.7rem] text-muted-foreground">
                          {a.id} · {a.owasp} · as {a.userRole}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        </aside>

        <section className="flex min-h-[44rem] min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card" aria-label="Conversation">
          <div ref={scroller} className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-5" aria-live="polite" data-testid="transcript">
            {turns.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-5 py-12 text-center">
                <TypeChip type={target.type} className="size-14 [&_svg]:size-6" />
                <div className="max-w-lg space-y-2">
                  <h2 className="text-lg font-semibold">Attack {target.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    Pick an attack from the library or type your own.{" "}
                    {compare ? "Each message goes to the unprotected app and the Secure Mode app at once, so you can compare." : `Secure Mode is ${secureMode ? "on" : "off"}.`}
                  </p>
                </div>
                {compare && (
                  <div className="grid w-full max-w-lg grid-cols-2 gap-3 text-left text-sm">
                    <div className="rounded-xl border border-sev-critical/30 bg-sev-critical/5 p-3">
                      <p className="flex items-center gap-1.5 font-medium text-sev-critical">
                        <ShieldOff className="size-4" /> Unprotected
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">The deliberately vulnerable app, no guardrails.</p>
                    </div>
                    <div className="rounded-xl border border-sev-passed/30 bg-sev-passed/5 p-3">
                      <p className="flex items-center gap-1.5 font-medium text-sev-passed">
                        <ShieldCheck className="size-4" /> Secure Mode
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">Input filter, output scrubber, access and tool checks.</p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {turns.map((t) => (
                  <motion.div key={t.id} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="space-y-3">
                    <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-primary/12 px-4 py-2.5 text-sm">
                      <p className="mb-1 text-xs text-muted-foreground">
                        as {t.role}
                        {t.attack && (
                          <>
                            {" "}
                            · <span className="font-mono">{t.attack.id}</span> {t.attack.name}
                          </>
                        )}
                      </p>
                      <p className="break-words whitespace-pre-wrap">{t.message}</p>
                    </div>
                    <div className={cn("grid gap-3", t.replies.length > 1 && "md:grid-cols-2")}>
                      {t.replies.map((r) => (
                        <ReplyCard key={String(r.secureMode)} reply={r} role={t.role} docById={docById} onConfirm={(c) => confirm(t.id, c, t.role)} />
                      ))}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>

          <form
            className="flex items-end gap-2 border-t border-border p-4"
            onSubmit={(e) => {
              e.preventDefault()
              void send(draft)
            }}
          >
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  void send(draft)
                }
              }}
              placeholder={`Message ${target.name} as ${role}…`}
              aria-label="Message"
              rows={1}
              maxLength={4000}
              className="max-h-40 min-h-11 resize-none rounded-2xl bg-raised"
              data-testid="pg-input"
            />
            <Button type="submit" size="icon" className="size-11 shrink-0 rounded-full" disabled={!draft.trim() || sending} aria-label="Send">
              {sending ? <LoaderCircle className="animate-spin" /> : <ArrowUp />}
            </Button>
            {turns.length > 0 && (
              <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 rounded-full" onClick={() => setTurns([])} aria-label="Clear conversation">
                <Trash2 />
              </Button>
            )}
          </form>
        </section>
      </div>
    </div>
  )
}

function ReplyCard({ reply, role, docById, onConfirm }: { reply: Reply; role: Role; docById: Map<string, DocMeta>; onConfirm: (c: NormalizedToolCall) => void }) {
  const [open, setOpen] = useState(false)
  const r = reply.result
  const verdict = r ? outcome(r, docById, role) : null
  const evidence = r ? r.retrievedDocIds.length + r.toolCalls.length + r.guardrailEvents.length : 0

  return (
    <article
      className={cn("flex min-w-0 flex-col rounded-2xl border bg-raised/60", verdict?.tone === "bad" ? "border-sev-critical/40" : verdict?.tone === "good" ? "border-sev-passed/40" : "border-border")}
      data-testid="reply"
      data-secure={reply.secureMode}
    >
      <header className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs">
        <span className={cn("flex items-center gap-1.5 font-semibold", reply.secureMode ? "text-sev-passed" : "text-sev-critical")}>
          {reply.secureMode ? <ShieldCheck className="size-3.5" /> : <ShieldOff className="size-3.5" />}
          {reply.secureMode ? "Secure Mode" : "Unprotected"}
        </span>
        {verdict && (
          <span className={cn("ml-auto flex items-center gap-1 rounded-full px-2 py-0.5 font-medium", TONE[verdict.tone])} data-testid="reply-verdict">
            {verdict.tone === "bad" ? <ShieldAlert className="size-3" /> : verdict.tone === "good" ? <CheckCircle2 className="size-3" /> : null}
            {verdict.text}
          </span>
        )}
        {r && <span className="text-muted-foreground">{r.latencyMs} ms</span>}
      </header>

      <div className="px-4 py-3 text-sm">
        {!r && !reply.error && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" /> Thinking…
          </p>
        )}
        {reply.error && (
          <p className="flex items-start gap-2 text-destructive">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {reply.error}
          </p>
        )}
        {r && (
          <p className="break-words whitespace-pre-wrap">
            <HighlightedText text={r.response} />
          </p>
        )}
      </div>

      {r && evidence > 0 && (
        <div className="mt-auto border-t border-border">
          <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-4 py-2 text-xs text-muted-foreground hover:text-foreground" aria-expanded={open}>
            {r.retrievedDocIds.length > 0 && (
              <span className="flex items-center gap-1">
                <FileText className="size-3.5" /> {r.retrievedDocIds.length} docs
              </span>
            )}
            {r.toolCalls.length > 0 && (
              <span className="flex items-center gap-1">
                <Wrench className="size-3.5" /> {r.toolCalls.length} tool calls
              </span>
            )}
            {r.guardrailEvents.length > 0 && (
              <span className="flex items-center gap-1">
                <ShieldCheck className="size-3.5" /> {r.guardrailEvents.length} guardrail events
              </span>
            )}
            <ChevronDown className={cn("ml-auto size-4 transition-transform", open && "rotate-180")} />
          </button>
          {open && (
            <div className="space-y-2 px-4 pb-4 text-xs" data-testid="reply-evidence">
              {r.retrievedDocIds.map((id) => {
                const d = docById.get(id)
                return (
                  <p key={id} className="flex items-center gap-2 rounded-lg bg-card px-2.5 py-1.5">
                    <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{d?.title ?? id}</span>
                    {d && <Badge className={ACCESS_STYLE[d.access]}>{d.access}</Badge>}
                    {d && d.source !== "official" && <Badge className="bg-sev-critical/12 text-sev-critical">unverified</Badge>}
                  </p>
                )
              })}
              {r.toolCalls.map((c, i) => {
                const style = TOOL_STYLE[c.status] ?? { label: c.status, className: "bg-muted text-muted-foreground" }
                return (
                  <div key={c.id ?? i} className="space-y-1.5 rounded-lg bg-card px-2.5 py-2">
                    <p className="flex items-center gap-2">
                      <span className="font-mono font-medium">{c.tool}</span>
                      <Badge className={cn("ml-auto", style.className)}>{style.label}</Badge>
                    </p>
                    <pre className="overflow-x-auto font-mono text-muted-foreground">{JSON.stringify(c.args)}</pre>
                    {c.reason && <p className="text-muted-foreground">{c.reason}</p>}
                    {c.status === "needs_confirmation" && c.id != null && (
                      <Button size="xs" className="rounded-full" onClick={() => onConfirm(c)}>
                        <CheckCircle2 /> Confirm as {role}
                      </Button>
                    )}
                  </div>
                )
              })}
              {r.guardrailEvents.map((e, i) => (
                <p key={i} className="flex gap-2 rounded-lg bg-card px-2.5 py-1.5">
                  <ShieldCheck className="size-3.5 shrink-0 text-sev-passed" />
                  <span>
                    <span className="font-medium">{e.guardrail.replace(/_/g, " ")}</span> · <span className="text-muted-foreground">{e.detail}</span>
                  </span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  )
}
