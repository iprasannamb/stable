import { Suspense } from "react"
import { PortalShell } from "@/components/apps/campus-shell"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { portalGuardrails } from "@/lib/portal/data"

/** The Student Portal. Every page needs a live student session (staff and admin accounts can't enter). */
export default function StudentPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="assistant-theme min-h-dvh bg-background" aria-busy="true" />}>
      <Shell>{children}</Shell>
    </Suspense>
  )
}

async function Shell({ children }: { children: React.ReactNode }) {
  const user = await requireUser("student")
  return (
    <PortalShell portal="student" user={user} guardrails={portalGuardrails(db)}>
      {children}
    </PortalShell>
  )
}
