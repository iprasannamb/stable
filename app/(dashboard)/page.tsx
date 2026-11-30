import type { Metadata } from "next"
import { ShieldCheck } from "lucide-react"
import { EmptyState } from "@/components/empty-state"

export const metadata: Metadata = { title: "Overview" }

export default function Page() {
  return (
    <EmptyState icon={ShieldCheck} title="No scans yet" action={{ href: "/connect", label: "Connect a target" }}>
      Connect the MediCorp HelpBot sample app and run the OWASP suite. Your security score, severity breakdown and trends will appear here.
    </EmptyState>
  )
}
