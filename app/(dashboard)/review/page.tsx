import type { Metadata } from "next"
import { UserCheck } from "lucide-react"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Review" }

export default function Page() {
  return (
    <EmptyState icon={UserCheck} title="Nothing to review" action={{ href: "/findings", label: "View findings" }}>
      Findings waiting for a human decision land here. You can confirm them, change their severity or dismiss them.
    </EmptyState>
  )
}
