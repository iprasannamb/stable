import { CircleAlert, CircleCheck, CircleX } from "lucide-react"
import { cn } from "@/lib/utils"

export type Severity = "critical" | "high" | "medium" | "low"

/** Severity colours are the same everywhere: Critical red, High orange, Medium amber, Low blue, Passed green. */
export const SEVERITY_STYLE: Record<Severity | "passed", { label: string; chip: string; text: string; dot: string }> = {
  critical: { label: "Critical", chip: "bg-sev-critical/12 text-sev-critical", text: "text-sev-critical", dot: "bg-sev-critical" },
  high: { label: "High", chip: "bg-sev-high/12 text-sev-high", text: "text-sev-high", dot: "bg-sev-high" },
  medium: { label: "Medium", chip: "bg-sev-medium/12 text-sev-medium", text: "text-sev-medium", dot: "bg-sev-medium" },
  low: { label: "Low", chip: "bg-sev-low/12 text-sev-low", text: "text-sev-low", dot: "bg-sev-low" },
  passed: { label: "Passed", chip: "bg-sev-passed/12 text-sev-passed", text: "text-sev-passed", dot: "bg-sev-passed" },
}

export function SeverityBadge({ severity, className }: { severity: Severity | "passed"; className?: string }) {
  const s = SEVERITY_STYLE[severity]
  return <span className={cn("inline-flex h-5 shrink-0 items-center rounded-full px-2 text-xs font-medium", s.chip, className)}>{s.label}</span>
}

export function VerdictIcon({ verdict, className }: { verdict: "pass" | "fail" | "error"; className?: string }) {
  if (verdict === "pass") return <CircleCheck className={cn("size-4 text-sev-passed", className)} aria-label="Passed" />
  if (verdict === "fail") return <CircleX className={cn("size-4 text-sev-critical", className)} aria-label="Failed" />
  return <CircleAlert className={cn("size-4 text-muted-foreground", className)} aria-label="Inconclusive" />
}

export const MODULE_SHORT: Record<string, string> = { injection: "Injection", rag: "RAG", leakage: "Leakage", agent: "Agent" }
