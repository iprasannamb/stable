import type { Metadata } from "next"
import { Suspense } from "react"
import { RunConsole } from "@/components/scan/run-console"
import { Skeleton } from "@/components/ui/skeleton"
import { db } from "@/lib/db"
import { listRuns } from "@/lib/scans/service"
import { getConnectedTarget } from "@/lib/targets/current"
import { listTargets } from "@/lib/targets/service"
import { listSuites, listTests } from "@/lib/tests/service"

export const metadata: Metadata = { title: "Run scan" }

export default function RunPage({ searchParams }: PageProps<"/run">) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-4 xl:grid-cols-[22rem_1fr]" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-96 rounded-2xl bg-card" />
          <Skeleton className="h-96 rounded-2xl bg-card" />
        </div>
      }
    >
      <RunData searchParams={searchParams} />
    </Suspense>
  )
}

async function RunData({ searchParams }: Pick<PageProps<"/run">, "searchParams">) {
  const [{ run }, connected] = await Promise.all([searchParams, getConnectedTarget()])
  const targets = listTargets(db).map(({ id, name, type, status, secureModeDefault }) => ({ id, name, type, status, secureModeDefault }))
  const suites = listSuites(db).map(({ id, name, description, testIds, version }) => ({ id, name, description, testIds, version }))
  const tests = listTests(db).map(({ id, name, module, owasp, severityIfFail, targetTypes, enabled, mitigation, turns }) => ({ id, name, module, owasp, severityIfFail, targetTypes, enabled, mitigation, turns: turns.length }))
  const recent = listRuns(db, 12)
  const initialRunId = typeof run === "string" && recent.some((r) => r.id === run) ? run : null

  return <RunConsole targets={targets} suites={suites} tests={tests} connectedId={connected?.id ?? null} recent={recent} initialRunId={initialRunId} />
}
