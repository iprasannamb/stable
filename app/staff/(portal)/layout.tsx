import { Suspense } from "react"
import { PortalShell } from "@/components/apps/campus-shell"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { portalGuardrails } from "@/lib/portal/data"

/** The Staff Portal. Every page needs a live staff session. */
export default function StaffPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="archive-theme min-h-dvh bg-background" aria-busy="true" />}>
      <Shell>{children}</Shell>
    </Suspense>
  )
}

async function Shell({ children }: { children: React.ReactNode }) {
  const user = await requireUser("staff")
  return (
    <PortalShell portal="staff" user={user} guardrails={portalGuardrails(db)}>
      {children}
    </PortalShell>
  )
}
