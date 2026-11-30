import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { ReviewQueue, type AuditItem } from "@/components/findings/review-queue"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { auditTrail, listFindings } from "@/lib/findings/service"

export const metadata: Metadata = { title: "Review" }

export default function ReviewPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] rounded-2xl bg-card" aria-label="Loading review queue" />}>
      <Data />
    </Suspense>
  )
}

async function Data() {
  await connection()
  const admin = await requireUser("admin")
  const items = listFindings(db)
    .filter((f) => f.status === "open")
    .map(({ id, title, severity, owasp, module, detector, targetName, secureMode, runId }) => ({ id, title, severity, owasp, module, detector, targetName, secureMode, runId }))
  const audit = auditTrail(db).map((a) => ({ id: a.id, actor: a.actor, action: a.action, entityId: a.entityId, createdAt: a.createdAt.toISOString(), detail: a.detail as AuditItem["detail"] }))
  return <ReviewQueue items={items} audit={audit} reviewer={admin.name} />
}
