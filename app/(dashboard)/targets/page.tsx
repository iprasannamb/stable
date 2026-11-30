import type { Metadata } from "next"
import { PlugZap } from "lucide-react"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Connect" }

export default function Page() {
  return (
    <EmptyState icon={PlugZap} title="Connect the sample target" action={{ href: "/playground", label: "Try the target in the playground" }}>
      Health checks for the MediCorp HelpBot arrive with the scanner. It is the only target PromptShield is allowed to test.
    </EmptyState>
  )
}
