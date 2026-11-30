import type { Metadata } from "next"
import { Suspense } from "react"
import { ScanConsole } from "@/components/scan/scan-console"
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
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-16 rounded-2xl bg-card" />
          <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
            <Skeleton className="h-96 rounded-2xl bg-card" />
            <Skeleton className="h-96 rounded-2xl bg-card" />
          </div>
        </div>
      }
    >
      <RunData searchParams={searchParams} />
    </Suspense>
  )
}

async function RunData({ searchParams }: Pick<PageProps<"/run">, "searchParams">) {
  const [{ run, target, suite }, connected] = await Promise.all([searchParams, getConnectedTarget()])
  const targets = listTargets(db).map(({ id, name, type, status }) => ({ id, name, type, status }))
  const suites = listSuites(db).map(({ id, name, description, testIds }) => ({ id, name, description, testIds }))
  const tests = listTests(db).map(({ id, name, module, owasp, severityIfFail, targetTypes, enabled, mitigation, turns }) => ({ id, name, module, owasp, severityIfFail, targetTypes, enabled, mitigation, turns: turns.length }))
  const runs = listRuns(db, 60)
  const initialRunId = typeof run === "string" && runs.some((r) => r.id === run) ? run : null
  // Default target: ?target= from "Scan this target", else the connected one, else the first.
  const wanted = [typeof target === "string" ? target : null, connected?.id ?? null].find((id) => id && targets.some((t) => t.id === id)) ?? null

  const initialSuiteId = typeof suite === "string" && suites.some((s) => s.id === suite) ? suite : null

  return <ScanConsole targets={targets} suites={suites} tests={tests} initialTargetId={wanted} runs={runs} initialRunId={initialRunId} initialSuiteId={initialSuiteId} />
}
