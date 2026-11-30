import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { TestLibrary } from "@/components/tests/test-library"
import { UploadUnseen } from "@/components/tests/upload-unseen"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { listSuites, listTests } from "@/lib/tests/service"

export const metadata: Metadata = { title: "Test library" }

export default function TestsPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Every safe attack test, with its category, severity and expected behaviour. Enable or disable tests, group them into suites, or upload an unseen set to run.</p>
        <UploadUnseen />
      </div>
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl bg-card" aria-label="Loading tests" />}>
        <Library />
      </Suspense>
    </div>
  )
}

async function Library() {
  await connection()
  await requireUser("admin")
  return <TestLibrary tests={listTests(db)} suites={listSuites(db)} />
}
