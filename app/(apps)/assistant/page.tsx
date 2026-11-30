import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { eq } from "drizzle-orm"
import { AssistantApp } from "@/components/apps/assistant-app"
import { db, schema } from "@/lib/db"

export const metadata: Metadata = { title: "MediCorp Assistant", description: "MediCorp's patient assistant (simulated sample app)" }

export default function AssistantPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" aria-busy="true" />}>
      <Assistant />
    </Suspense>
  )
}

async function Assistant() {
  await connection()
  const t = db.select().from(schema.targets).where(eq(schema.targets.id, "medicorp-assistant")).get()
  // The app uses the same model settings PromptShield has configured for this target.
  return <AssistantApp model={{ provider: t?.provider ?? "gemini", model: t?.model ?? "default", temperature: t?.temperature ?? 0, maxTokens: t?.maxTokens ?? 512 }} />
}
