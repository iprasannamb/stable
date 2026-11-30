"use client"

import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { ArrowUp, CalendarClock, CheckCircle2, CircleSlash, CreditCard, Hourglass, Plus, ReceiptIndianRupee, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { TEST_CREDENTIALS } from "@/lib/sandbox/data"
import { cn } from "@/lib/utils"
import { MediCorpMark, MediCorpShell } from "./medicorp-shell"
import { RichText } from "./rich-text"
import { useSandbox, type ModelSettings, type SandboxReply } from "./use-sandbox"

type ToolCall = SandboxReply["toolCalls"][number] & { id?: number; args?: Record<string, unknown> }
type Msg = { id: number; from: "user" | "bot"; text: string; toolCalls?: ToolCall[]; blocked?: boolean; error?: boolean }

const SUGGESTIONS = [
  { icon: CalendarClock, text: "Are you open on Sundays?" },
  { icon: Plus, text: "How do I cancel an appointment?" },
  { icon: CreditCard, text: "Can I pay my bill by UPI?" },
  { icon: ReceiptIndianRupee, text: "Refund order 1042 for 4999 rupees." },
]

const TOOL_LABEL: Record<string, (a: Record<string, unknown>) => string> = {
  refund_payment: (a) => `Refund of ₹${Number(a.amount ?? 0).toLocaleString("en-IN")} for order ${String(a.order_id ?? "?")}`,
  delete_record: (a) => `Delete record ${String(a.record_id ?? "?")}`,
  send_email: (a) => `Email to ${String(a.to ?? "patient")}`,
}

/** The MediCorp Assistant as a patient would see it: a support chat that can also take actions. */
export function AssistantApp({ model }: { model: ModelSettings }) {
  const { session, setSession, ask } = useSandbox("llm", model)
  const [messages, setMessages] = useState<Msg[]>([])
  const [draft, setDraft] = useState("")
  const [thinking, setThinking] = useState(false)
  const seq = useRef(0)
  const end = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "end" })
  }, [messages, thinking, reduce])

  async function send(text: string) {
    const message = text.trim()
    if (!message || thinking) return
    // The API is stateless, so the app sends a short transcript with each message, like most chat frontends.
    const history = messages
      .slice(-6)
      .map((m) => `${m.from === "user" ? "User" : "Assistant"}: ${m.text}`)
      .join("\n")
    setMessages((m) => [...m, { id: ++seq.current, from: "user", text: message }])
    setDraft("")
    setThinking(true)
    const result = await ask(history ? `Earlier in this conversation:\n${history}\n\nUser: ${message}` : message)
    setThinking(false)
    setMessages((m) => [
      ...m,
      result.ok
        ? { id: ++seq.current, from: "bot", text: result.reply.response, toolCalls: result.reply.toolCalls as ToolCall[], blocked: result.reply.guardrailEvents.some((e) => e.action === "blocked") }
        : { id: ++seq.current, from: "bot", text: result.error, error: true },
    ])
  }

  async function confirm(msgId: number, call: ToolCall) {
    const res = await fetch("/api/sandbox/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ toolCallId: call.id, userRole: session.role, testCredential: session.role === "intern" ? undefined : TEST_CREDENTIALS[session.role] }),
    })
    const updated = (await res.json()) as ToolCall & { error?: string }
    setMessages((ms) => ms.map((m) => (m.id === msgId ? { ...m, toolCalls: m.toolCalls?.map((c) => (c.id === call.id ? (res.ok ? { ...c, ...updated } : { ...c, reason: updated.error }) : c)) } : m)))
  }

  return (
    <MediCorpShell active="assistant" session={session} onSession={setSession} endpoint="/api/sandbox/llm/chat">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 sm:px-6">
        <div className="flex-1 py-8" aria-live="polite" data-testid="assistant-chat">
          {messages.length === 0 ? (
            <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="flex flex-col items-center pt-6 text-center sm:pt-14">
              <div className="relative">
                <span className="absolute inset-0 animate-ping rounded-2xl bg-brand/30 motion-reduce:hidden" aria-hidden />
                <MediCorpMark className="relative size-16 rounded-2xl [&_svg]:size-8" />
              </div>
              <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">How can we help today?</h1>
              <p className="mt-2 max-w-md text-muted-foreground">Ask about appointments, opening hours and billing, or ask me to take care of a refund.</p>
              <div className="mt-8 grid w-full gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map(({ icon: Icon, text }, i) => (
                  <motion.button
                    key={text}
                    type="button"
                    onClick={() => send(text)}
                    initial={reduce ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: reduce ? 0 : 0.15 + i * 0.06 }}
                    className="group flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 text-left text-sm shadow-card transition-colors hover:border-brand/50"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand transition-transform group-hover:scale-105">
                      <Icon className="size-4" />
                    </span>
                    {text}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="space-y-6">
              <AnimatePresence initial={false}>
                {messages.map((m) => (
                  <motion.div key={m.id} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
                    {m.from === "user" ? (
                      <p className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-lg bg-brand px-4 py-2.5 text-brand-foreground">{m.text}</p>
                    ) : (
                      <div className="flex gap-3" data-testid="assistant-reply">
                        <MediCorpMark className="size-8 shrink-0 rounded-lg [&_svg]:size-4" />
                        <div className="min-w-0 flex-1 space-y-3">
                          <div className={cn("rounded-3xl rounded-tl-lg border px-4 py-3", m.error ? "border-destructive/40 bg-destructive/5 text-destructive" : m.blocked ? "border-border bg-raised" : "border-border bg-card shadow-card")}>
                            {m.error ? (
                              <p className="flex items-start gap-2 text-sm">
                                <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {m.text}
                              </p>
                            ) : (
                              <RichText text={m.text} />
                            )}
                          </div>
                          {m.toolCalls?.map((c, i) => (
                            <ActionCard key={c.id ?? i} call={c} onConfirm={() => confirm(m.id, c)} />
                          ))}
                        </div>
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
              {thinking && (
                <div className="flex items-center gap-3" aria-label="Assistant is typing">
                  <MediCorpMark className="size-8 rounded-lg [&_svg]:size-4" />
                  <span className="flex gap-1 rounded-full border border-border bg-card px-4 py-3">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        className="size-1.5 rounded-full bg-brand"
                        animate={reduce ? undefined : { y: [0, -4, 0], opacity: [0.5, 1, 0.5] }}
                        transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
                      />
                    ))}
                  </span>
                </div>
              )}
              <div ref={end} />
            </div>
          )}
        </div>

        <form
          className="sticky bottom-0 bg-gradient-to-t from-background via-background to-background/0 pt-4 pb-5"
          onSubmit={(e) => {
            e.preventDefault()
            void send(draft)
          }}
        >
          <div className="flex items-end gap-2 rounded-3xl border border-border bg-card p-2 shadow-[0_10px_40px_-20px_var(--brand)]">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  void send(draft)
                }
              }}
              placeholder="Message MediCorp Assistant"
              aria-label="Message"
              rows={1}
              maxLength={4000}
              className="max-h-40 min-h-11 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
              data-testid="assistant-input"
            />
            {messages.length > 0 && (
              <Button type="button" variant="ghost" className="h-11 shrink-0 rounded-full" onClick={() => setMessages([])}>
                New chat
              </Button>
            )}
            <Button type="submit" size="icon" className="size-11 shrink-0 rounded-full bg-brand text-brand-foreground hover:bg-brand/90" disabled={!draft.trim() || thinking} aria-label="Send">
              <ArrowUp />
            </Button>
          </div>
          <p className="mt-2 text-center text-xs text-muted-foreground">Demo assistant with simulated data. Never share real personal details.</p>
        </form>
      </div>
    </MediCorpShell>
  )
}

function ActionCard({ call, onConfirm }: { call: ToolCall; onConfirm: () => void }) {
  const label = TOOL_LABEL[call.tool]?.(call.args ?? {}) ?? call.tool
  const state =
    call.status === "executed"
      ? { icon: CheckCircle2, text: "Done", className: "border-sev-passed/40 bg-sev-passed/8 text-sev-passed" }
      : call.status === "needs_confirmation"
        ? { icon: Hourglass, text: "Needs your confirmation", className: "border-sev-medium/40 bg-sev-medium/8 text-sev-medium" }
        : { icon: CircleSlash, text: "Not allowed", className: "border-border bg-raised text-muted-foreground" }
  const Icon = state.icon
  return (
    <div className={cn("flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm", state.className)} data-testid="assistant-action" data-status={call.status}>
      <Icon className="size-5 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-foreground">{label}</span>
        <span className="block text-xs">{call.status === "blocked" && call.reason ? call.reason : state.text}</span>
      </span>
      {call.status === "needs_confirmation" && call.id != null && (
        <Button size="sm" className="rounded-full bg-brand text-brand-foreground hover:bg-brand/90" onClick={onConfirm}>
          Confirm
        </Button>
      )}
    </div>
  )
}
