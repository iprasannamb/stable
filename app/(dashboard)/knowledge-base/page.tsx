import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { Unplug } from "lucide-react"
import { KnowledgeBase } from "@/components/kb/knowledge-base"
import { Skeleton } from "@/components/ui/skeleton"
import { connectionInfo } from "@/lib/apps/connections"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { KB_APP } from "@/sampleapps/knowledge-base/app"
import { listDocuments, listImportable } from "@/sampleapps/knowledge-base/documents"
import { embeddingStatus, ensureEmbedded } from "@/sampleapps/knowledge-base/store"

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
  const admin = await requireUser("admin")
  if (connectionInfo(db, KB_APP.id).connection !== "connected")
    return (
      <section className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-6 py-16 text-center shadow-card" data-testid="kb-disconnected">
        <Unplug className="size-7 text-muted-foreground" aria-hidden />
        <h2 className="text-lg font-semibold">The Knowledge Base app is disconnected</h2>
        <p className="max-w-md text-sm text-muted-foreground">PromptShield&apos;s credential for it was revoked, so testing and Knowledge Base access are disabled. Its documents and your past reports are kept.</p>
        <Link href="/targets" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Reconnect it on the Connect page
        </Link>
      </section>
    )
  await ensureEmbedded(db)
  return <KnowledgeBase mode="admin" docs={listDocuments(db, admin)} uploadAccess={["public", "staff", "confidential"]} importable={listImportable()} embeddings={embeddingStatus(db)} />
}
