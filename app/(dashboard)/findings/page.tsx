import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { FindingsTable } from "@/components/findings/findings-table"
import { Skeleton } from "@/components/ui/skeleton"
import { db } from "@/lib/db"
import { listFindings } from "@/lib/findings/service"

export const metadata: Metadata = { title: "Findings" }

export default function FindingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading findings">
          <Skeleton className="h-24 rounded-2xl bg-card" />
          <Skeleton className="h-[30rem] rounded-2xl bg-card" />
        </div>
      }
    >
      <Data />
    </Suspense>
  )
}

async function Data() {
  await connection()
  const rows = listFindings(db).map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null }))
  return <FindingsTable rows={rows} />
}
