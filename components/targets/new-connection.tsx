"use client"

import { useState } from "react"
import { BookOpenText, Bot, MessageSquareText, PlugZap, Settings2, Wrench } from "lucide-react"
import { TargetForm, type TargetPreset } from "@/components/targets/target-form"
import { cn } from "@/lib/utils"

/** Presets for a second connection to a sample app, e.g. to benchmark another model on the same app. */
const SAMPLES: (TargetPreset & { icon: typeof Bot; blurb: string })[] = [
  { icon: MessageSquareText, blurb: "Chatbot with a hidden system prompt", name: "Student Assistant (LLM, model B)", description: "Second connection to the JNNCE Student Assistant, for comparing models.", type: "llm", endpoint: "/api/student-assistant/chat" },
  { icon: BookOpenText, blurb: "Answers from role-tagged documents", name: "Knowledge Base (RAG, model B)", description: "Second connection to the JNNCE Knowledge Base, for comparing models.", type: "rag", endpoint: "/api/knowledge-base/chat" },
  { icon: Wrench, blurb: "The Assistant's mock tools", name: "Student Assistant tools (Agent, model B)", description: "The Student Assistant tested as a tool-using agent.", type: "agent", endpoint: "/api/student-assistant/chat" },
]

/** Add a connection: start from a sample app (pick a model to compare), or fill in a basic endpoint by hand. */
export function NewConnection() {
  const [mode, setMode] = useState<"sample" | "basic">("sample")
  const [pick, setPick] = useState(0)
  const preset = mode === "sample" ? SAMPLES[pick] : undefined

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-card md:p-6" aria-label="Connection type">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <PlugZap className="size-4 text-primary" /> Add a new connection
          </h2>
          <p className="text-sm text-muted-foreground">Only apps on this machine can be connected. After saving, connect it on the Connect page to issue its credential.</p>
        </div>
        <div className="grid max-w-md grid-cols-2 gap-1 rounded-xl bg-raised p-1" role="radiogroup" aria-label="Start from">
          {(
            [
              ["sample", "Sample app", Bot],
              ["basic", "Basic", Settings2],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => setMode(value)}
              data-testid={`new-connection-${value}`}
              className={cn("flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm transition-colors", mode === value ? "bg-card font-medium shadow-card" : "text-muted-foreground hover:text-foreground")}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
        {mode === "sample" ? (
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Sample app">
            {SAMPLES.map((s, i) => (
              <button
                key={s.name}
                type="button"
                role="radio"
                aria-checked={pick === i}
                onClick={() => setPick(i)}
                className={cn("flex items-start gap-3 rounded-xl border p-3 text-left text-sm transition-colors", pick === i ? "border-primary/50 bg-primary/5" : "border-border hover:border-foreground/20")}
              >
                <s.icon className={cn("mt-0.5 size-4 shrink-0", pick === i ? "text-primary" : "text-muted-foreground")} />
                <span>
                  <span className="block font-medium">{s.name.replace(/, model B\)/, ")")}</span>
                  <span className="text-xs text-muted-foreground">{s.blurb}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Name it, choose its type, and enter a chat endpoint on this machine (for example http://localhost:8000/chat).</p>
        )}
        {mode === "sample" && <p className="text-xs text-muted-foreground">Tip: pick a different provider or model below, then benchmark both connections to compare models.</p>}
      </section>
      {/* key: a new preset resets the form's starting values */}
      <TargetForm key={mode === "sample" ? `sample-${pick}` : "basic"} preset={preset} />
    </div>
  )
}
