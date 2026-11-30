import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { BenchmarkView } from "@/components/benchmark/benchmark-view"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { getBenchmark } from "@/lib/benchmark"
import { db } from "@/lib/db"

export const metadata: Metadata = { title: "Benchmark" }

export default function BenchmarkPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl bg-card" aria-label="Loading benchmark" />}>
      <Data />
    </Suspense>
  )
}

async function Data() {
  await connection()
  await requireUser("admin")
  return <BenchmarkView data={getBenchmark(db)} />
}
