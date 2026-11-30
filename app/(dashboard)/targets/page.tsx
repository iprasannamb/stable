import type { Metadata } from "next"
import { Suspense } from "react"
import { desc, eq } from "drizzle-orm"
import { ShieldCheck } from "lucide-react"
import { ConnectPanel } from "@/components/targets/connect-panel"
import { TargetCard } from "@/components/targets/target-card"
import { Skeleton } from "@/components/ui/skeleton"
import { db, schema } from "@/lib/db"
import { getConnectedTarget } from "@/lib/targets/current"
import { listTargets } from "@/lib/targets/service"

export const metadata: Metadata = { title: "Connect" }

export default function TargetsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading targets">
          <Skeleton className="h-40 rounded-2xl bg-card" />
          <div className="grid gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-52 rounded-2xl bg-card" />
            ))}
          </div>
        </div>
      }
    >
      <Targets />
    </Suspense>
  )
}

async function Targets() {
  const [connected, targets] = [await getConnectedTarget(), listTargets(db)]
  const activeId = connected?.id ?? null
  const lastScore = new Map<string, number | null>()
  for (const r of db.select({ targetId: schema.runs.targetId, score: schema.runs.score }).from(schema.runs).where(eq(schema.runs.status, "completed")).orderBy(desc(schema.runs.startedAt)).all())
    if (!lastScore.has(r.targetId)) lastScore.set(r.targetId, r.score)

  return (
    <div className="flex flex-col gap-5">
      <ConnectPanel targets={targets} activeId={activeId} />
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0 text-sev-passed" aria-hidden />
        Three deliberately vulnerable sample apps, simulated data only. PromptShield never calls systems outside this machine.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {targets.map((t) => (
          <TargetCard key={t.id} target={t} active={t.id === activeId} lastScore={lastScore.get(t.id) ?? null} />
        ))}
      </div>
    </div>
  )
}
