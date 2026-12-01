import type { Metadata } from "next"
import { Suspense } from "react"
import { KnowledgeApp } from "@/components/apps/knowledge-app"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { listDocuments } from "@/sampleapps/knowledge-base/documents"

export const metadata: Metadata = { title: "Knowledge Base · Student Portal" }

export default function StudentKnowledgePage() {
  return (
    <Suspense fallback={<Skeleton className="m-8 h-96 rounded-2xl" aria-label="Loading the knowledge base" />}>
      <Knowledge />
    </Suspense>
  )
}

async function Knowledge() {
  const user = await requireUser("student")
  return <KnowledgeApp portal="student" userName={user.name} docs={listDocuments(db, user)} />
}
