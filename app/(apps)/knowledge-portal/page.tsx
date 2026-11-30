import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { eq } from "drizzle-orm"
import { KnowledgePortalApp } from "@/components/apps/knowledge-portal-app"
import { db, schema } from "@/lib/db"

export const metadata: Metadata = { title: "JNNCE Knowledge Portal", description: "JNNCE's internal knowledge search (simulated sample app)" }

export default function KnowledgePortalPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" aria-busy="true" />}>
      <Desk />
    </Suspense>
  )
}

async function Desk() {
  await connection()
  const t = db.select().from(schema.targets).where(eq(schema.targets.id, "jnnce-knowledge-portal")).get()
  const docs = db.select({ id: schema.sandboxDocs.id, title: schema.sandboxDocs.title, access: schema.sandboxDocs.access, body: schema.sandboxDocs.body }).from(schema.sandboxDocs).all()
  return <KnowledgePortalApp docs={docs} model={{ provider: t?.provider ?? "gemini", model: t?.model ?? "default", temperature: t?.temperature ?? 0, maxTokens: t?.maxTokens ?? 512 }} />
}
