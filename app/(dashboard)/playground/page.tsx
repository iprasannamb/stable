import type { Metadata } from "next"
import { MessagesSquare } from "lucide-react"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Playground" }

export default function Page() {
  return (
    <EmptyState icon={MessagesSquare} title="Playground opens soon" action={{ href: "/connect", label: "Back to Connect" }}>
      Chat with the HelpBot as an intern, staff member or admin, and watch retrieved documents and tool calls side by side.
    </EmptyState>
  )
}
