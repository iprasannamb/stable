import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { TriangleAlert } from "lucide-react"
import { AttackSurface } from "@/components/overview/attack-surface"
import { QuickStart } from "@/components/overview/quick-start"
import { RiskScore } from "@/components/overview/risk-score"
import { ScoreTrend } from "@/components/overview/score-trend"
import { RunsTable } from "@/components/overview/runs-table"
import { TargetPosture } from "@/components/overview/target-posture"
import { Skeleton } from "@/components/ui/skeleton"
import { db } from "@/lib/db"
import { getOverview } from "@/lib/overview"
import { getConnectedTarget } from "@/lib/targets/current"
import { listTargets } from "@/lib/targets/service"

export const metadata: Metadata = { title: "Overview" }

export default function OverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <OverviewData />
    </Suspense>
  )
}

/** Loading state shaped like the page, so nothing jumps when data arrives. */
function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading overview">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(17rem,1fr)]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <Skeleton className="mb-4 h-6 w-48" />
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-44 rounded-xl" />
            ))}
          </div>
        </div>
        <Skeleton className="h-72 rounded-2xl bg-card" />
      </div>
      <Skeleton className="h-96 rounded-2xl bg-card" />
    </div>
  )
}

async function OverviewData() {
  await connection()
  let data: ReturnType<typeof getOverview>
  try {
    data = getOverview(db)
  } catch (e) {
    console.error("[overview]", e)
    return (
      <section className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-card px-6 py-16 text-center" role="alert" data-testid="overview-error">
        <TriangleAlert className="size-6 text-destructive" aria-hidden />
        <h2 className="font-semibold">The dashboard couldn&apos;t load scan data</h2>
        <p className="max-w-md text-sm text-muted-foreground">The local database didn&apos;t answer. Check the server is running and the data folder is writable, then reload.</p>
        <Link href="/" className="text-sm text-primary underline-offset-4 hover:underline">
          Reload the overview
        </Link>
      </section>
    )
  }

  const connected = await getConnectedTarget()
  const quickTarget = connected?.id ?? listTargets(db)[0]?.id

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(17rem,1fr)]">
        <AttackSurface series={data.series} />
        <RiskScore score={data.score} current={data.current} />
      </div>
      <ScoreTrend series={data.series} />
      <TargetPosture targets={data.surface} />
      <RunsTable rows={data.rows} quickStart={quickTarget ? <QuickStart targetId={quickTarget} /> : null} />
    </div>
  )
}
