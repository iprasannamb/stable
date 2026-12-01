import type { Metadata } from "next"
import { Suspense } from "react"
import { KnowledgeBase } from "@/components/kb/knowledge-base"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { listDocuments, uploadAccessFor } from "@/sampleapps/knowledge-base/documents"

export const metadata: Metadata = { title: "Documents · Staff Portal" }

export default function StaffDocumentsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-semibold tracking-[-0.03em]">Documents</h1>
      <p className="mt-1 mb-6 max-w-2xl text-sm text-muted-foreground">
        Everything staff can read in the Knowledge Base. Upload notes, papers or staff-only documents; you can change or remove the ones you uploaded. Staff uploads are signed, so Secure Mode trusts them.
      </p>
      <Suspense fallback={<Skeleton className="h-[30rem] rounded-2xl" aria-label="Loading documents" />}>
        <Documents />
      </Suspense>
    </div>
  )
}

async function Documents() {
  const user = await requireUser("staff")
  return <KnowledgeBase mode="staff" docs={listDocuments(db, user)} uploadAccess={uploadAccessFor("staff")} defaultDepartment={user.department} />
}
