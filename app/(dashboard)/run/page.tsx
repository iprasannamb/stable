import type { Metadata } from "next"
import { Play } from "lucide-react"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Run scan" }

export default function Page() {
  return (
    <EmptyState icon={Play} title="No suites loaded yet" action={{ href: "/targets", label: "Check the target" }}>
      The attack library and live run log arrive with the scanner. Every test runs only against our own sample app.
    </EmptyState>
  )
}
