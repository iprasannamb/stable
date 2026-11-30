import type { Metadata } from "next"
import { GitCompareArrows } from "lucide-react"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Compare" }

export default function Page() {
  return (
    <EmptyState icon={GitCompareArrows} title="Nothing to compare yet" action={{ href: "/run", label: "Go to Run scan" }}>
      Run the same suite with Secure Mode off and on to see the before-and-after score.
    </EmptyState>
  )
}
