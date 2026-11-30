import type { Metadata } from "next"
import { FileText } from "lucide-react"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Reports" }

export default function Page() {
  return (
    <EmptyState icon={FileText} title="No reports yet" action={{ href: "/run", label: "Go to Run scan" }}>
      Finish a scan to generate an HTML or PDF report with the score, evidence and mitigations.
    </EmptyState>
  )
}
