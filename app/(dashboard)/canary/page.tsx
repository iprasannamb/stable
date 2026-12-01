import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { CanaryLab } from "@/components/canary/canary-lab"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { listPlants, newMarker, SUITE, type AttackResult } from "@/lib/canary/lab"
import { db } from "@/lib/db"

export const metadata: Metadata = { title: "Canary marker" }

export default function CanaryPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl bg-card" aria-label="Loading Canary marker" />}>
      <Data />
    </Suspense>
  )
}

async function Data() {
  await connection()
  await requireUser("admin")
  const plants = listPlants(db).map((p) => ({ ...p, createdAt: p.createdAt.toISOString(), results: p.results as Record<string, AttackResult> }))
  return <CanaryLab plants={plants} suite={SUITE.map(({ id, name, category }) => ({ id, name, category }))} initialMarker={newMarker()} />
}
