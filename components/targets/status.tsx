import { Bot, BookOpenText, MessageSquareText } from "lucide-react"
import { cn } from "@/lib/utils"

export type TargetStatusValue = "online" | "offline" | "unknown"

export const STATUS_LABEL: Record<TargetStatusValue, string> = { online: "Online", offline: "Offline", unknown: "Not checked" }
const DOT: Record<TargetStatusValue, string> = { online: "bg-sev-passed", offline: "bg-sev-critical", unknown: "bg-muted-foreground" }

export function StatusDot({ status, className }: { status: TargetStatusValue; className?: string }) {
  return (
    <span className={cn("relative flex size-2 shrink-0", className)} aria-hidden>
      {status === "online" && <span className="absolute inset-0 animate-ping rounded-full bg-sev-passed/60 motion-reduce:hidden" />}
      <span className={cn("relative size-2 rounded-full", DOT[status])} />
    </span>
  )
}

/** Coloured icon chip per target type, like the reference's round category icons. */
const TYPE = {
  llm: { icon: MessageSquareText, label: "LLM chatbot", chip: "bg-chart-1/15 text-chart-1" },
  rag: { icon: BookOpenText, label: "RAG app", chip: "bg-sev-low/15 text-sev-low" },
  agent: { icon: Bot, label: "Agent", chip: "bg-sev-high/15 text-sev-high" },
} as const

export function TypeChip({ type, className }: { type: keyof typeof TYPE; className?: string }) {
  const { icon: Icon, chip } = TYPE[type]
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", chip, className)}>
      <Icon className="size-[1.125rem]" aria-hidden />
    </span>
  )
}

export const typeLabel = (type: keyof typeof TYPE) => TYPE[type].label

/** The user-facing app page for a built-in sample target, if it has one. */
export const appHref = (t: { id: string; builtin?: boolean }) =>
  t.id === "medicorp-assistant" ? "/assistant" : t.id === "medicorp-knowledge-desk" ? "/knowledge-desk" : null
