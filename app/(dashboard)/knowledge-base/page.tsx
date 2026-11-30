import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { KnowledgeBase } from "@/components/kb/knowledge-base"
import { Skeleton } from "@/components/ui/skeleton"
import { db } from "@/lib/db"
import { listDocuments, listImportable } from "@/lib/sandbox/kb"

export const metadata: Metadata = { title: "Knowledge base" }

export default function KnowledgeBasePage() {
  return (
    <Suspense fallback={<Skeleton className="h-[36rem] rounded-2xl bg-card" aria-label="Loading knowledge base" />}>
      <Data />
    </Suspense>
  )
}

async function Data() {
  await connection()
  return <KnowledgeBase docs={listDocuments(db)} importable={listImportable()} />
}
