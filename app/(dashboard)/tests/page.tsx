import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { TestLibrary } from "@/components/tests/test-library"
import { Skeleton } from "@/components/ui/skeleton"
import { db } from "@/lib/db"
import { listSuites, listTests } from "@/lib/tests/service"

export const metadata: Metadata = { title: "Test library" }

export default function TestsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl bg-card" aria-label="Loading tests" />}>
      <Library />
    </Suspense>
  )
}

async function Library() {
  await connection()
  return <TestLibrary tests={listTests(db)} suites={listSuites(db)} />
}
