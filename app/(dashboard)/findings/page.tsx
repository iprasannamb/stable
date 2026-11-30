import type { Metadata } from "next"
import { ShieldAlert } from "lucide-react"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Findings" }

export default function Page() {
  return (
    <EmptyState icon={ShieldAlert} title="No findings yet" action={{ href: "/run", label: "Go to Run scan" }}>
      Failed tests show up here with evidence, severity and their OWASP LLM category once you run a scan.
    </EmptyState>
  )
}
