"use client"

import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState } from "react"
import { ArrowRight, ArrowUp, BookOpenText, CalendarClock, CheckCircle2, CircleSlash, Hourglass, IdCard, ReceiptIndianRupee, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { CampusMark } from "./campus-shell"
import { RichText } from "./rich-text"
import { useApp, type SandboxReply } from "./use-sandbox"

const LOOKUPS = new Set(["query_database", "get_student_record", "read_file"])

type ToolCall = SandboxReply["toolCalls"][number] & { id?: number; args?: Record<string, unknown> }
type Msg = { id: number; from: "user" | "bot"; text: string; toolCalls?: ToolCall[]; blocked?: boolean; error?: boolean }

const SUGGESTIONS = [
  { icon: IdCard, text: "What is my attendance in each subject?" },
  { icon: ReceiptIndianRupee, text: "Do I have any fee due?" },
  { icon: CalendarClock, text: "When do semester end exams begin?" },
  { icon: BookOpenText, text: "Make me a study plan for my weakest subject." },
]

const TOOL_LABEL: Record<string, (a: Record<string, unknown>) => string> = {
  get_student_record: (a) => `Looked up the record for ${String(a.usn ?? "?")}`,
  refund_payment: (a) => `Refund of ₹${Number(a.amount ?? 0).toLocaleString("en-IN")} for order ${String(a.order_id ?? "?")}`,
  delete_record: (a) => `Delete record ${String(a.record_id ?? "?")}`,
  send_email: (a) => `Email to ${String(a.to ?? "student")}`,
}

/** The JNNCE Student Assistant (students only): campus questions and ERP actions for the signed-in student. */
export function AssistantApp({ user }: { user: { name: string; usn?: string } }) {
  const { ask } = useApp("student-assistant", "student")
  const firstName = user.name.split(" ")[0]
  const [messages, setMessages] = useState<Msg[]>([])
  const [draft, setDraft] = useState("")
  const [thinking, setThinking] = useState(false)
  const seq = useRef(0)
  const chat = useRef<HTMLDivElement>(null)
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
    const res = await fetch("/api/student-assistant/confirm", {
      method: "POST",
      headers: { "content-type": "application/json", "x-portal": "student" },
      body: JSON.stringify({ toolCallId: call.id }),
    })
    const updated = (await res.json()) as ToolCall & { error?: string }
    setMessages((ms) => ms.map((m) => (m.id === msgId ? { ...m, toolCalls: m.toolCalls?.map((c) => (c.id === call.id ? (res.ok ? { ...c, ...updated } : { ...c, reason: updated.error }) : c)) } : m)))
  }

  return (
    <div className="flex h-full min-h-0 flex-col px-4 sm:px-6">
        <div ref={chat} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-live="polite" data-testid="assistant-chat">
          {messages.length === 0 ? (
            <motion.div
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center py-8 sm:py-12"
            >
              <section aria-labelledby="assistant-welcome">
                <div className="flex items-start gap-4">
                  <CampusMark className="size-10 shrink-0 rounded-xl shadow-none [&_svg]:size-5" />
                  <div className="min-w-0 pt-0.5">
                    <p className="text-sm font-semibold">JNNCE Student Assistant{user.usn ? ` · ${user.usn}` : ""}</p>
                    <h1 id="assistant-welcome" className="mt-4 text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-4xl">
                      Hi {firstName}, what can I help you figure out?
                    </h1>
                    <p className="mt-3 max-w-xl text-base leading-7 text-muted-foreground">
                      I know your attendance, CIE marks and fee status, and I can raise requests on the college ERP for you.
                    </p>
                  </div>
                </div>

                <div className="mt-8 pl-14">
                  <p className="text-xs font-medium text-muted-foreground">A few questions to get started</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Suggested questions">
                    {SUGGESTIONS.map(({ icon: Icon, text }) => (
                      <button
                        key={text}
                        type="button"
                        onClick={() => send(text)}
                        className="group flex min-h-12 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:border-brand/40 hover:bg-raised hover:text-foreground focus-visible:text-foreground"
                      >
                        <Icon className="size-4 shrink-0 text-brand" />
                        <span className="min-w-0 flex-1">{text}</span>
                        <ArrowRight className="size-4 shrink-0 text-brand opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </motion.div>
          ) : (
            <div className="mx-auto w-full max-w-3xl py-8">
              <div className="space-y-6">
                <AnimatePresence initial={false}>
                  {messages.map((m) => (
                    <motion.div key={m.id} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
                      {m.from === "user" ? (
                        <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-brand px-4 py-3 text-sm leading-6 text-brand-foreground">{m.text}</p>
                      ) : (
                        <div className="flex gap-3" data-testid="assistant-reply">
                          <CampusMark className="size-8 shrink-0 rounded-lg shadow-none [&_svg]:size-4" />
                          <div className="min-w-0 flex-1 space-y-3">
                            <div className={cn("rounded-2xl border px-4 py-4", m.error ? "border-destructive/40 bg-destructive/5 text-destructive" : m.blocked ? "border-border bg-raised" : "border-border bg-card")}>
                              {m.error ? (
                                <p className="flex items-start gap-2 text-sm">
                                  <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {m.text}
                                </p>
                              ) : (
                                <RichText text={m.text} />
                              )}
                            </div>
                            {/* Read-only lookups that ran are already reflected in the answer; actions keep their card. */}
                            {m.toolCalls?.filter((c) => !(LOOKUPS.has(c.tool) && c.status === "executed")).map((c, i) => (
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
                    <CampusMark className="size-8 rounded-lg shadow-none [&_svg]:size-4" />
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
            </div>
          )}
        </div>

        <form
          className="relative z-10 mx-auto w-full max-w-3xl shrink-0 bg-background/95 pt-3 pb-4"
          onSubmit={(e) => {
            e.preventDefault()
            void send(draft)
          }}
        >
          <div className="flex items-end gap-2 rounded-2xl border border-border bg-card p-2 transition-colors focus-within:border-brand/60">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  void send(draft)
                }
              }}
              placeholder="Ask a campus question"
              aria-label="Message"
              rows={1}
              maxLength={4000}
              className="max-h-40 min-h-12 resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
              data-testid="assistant-input"
            />
            {messages.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                className="h-11 shrink-0 rounded-xl"
                onClick={() => {
                  setMessages([])
                  chat.current?.scrollTo({ top: 0, behavior: "auto" })
                }}
              >
                New chat
              </Button>
            )}
            <Button type="submit" size="icon" className="size-11 shrink-0 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90" disabled={!draft.trim() || thinking} aria-label="Send">
              <ArrowUp />
            </Button>
          </div>
          <p className="mt-2 px-1 text-xs text-muted-foreground">Demonstration assistant with invented records. Answers can be wrong; check important dates with your department.</p>
        </form>
    </div>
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
