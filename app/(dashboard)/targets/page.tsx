import type { Metadata } from "next"
import Link from "next/link"

import { Suspense } from "react"
import { Plus, ShieldCheck } from "lucide-react"
import { EmptyState } from "@/components/empty-state"
import { ConnectPanel } from "@/components/targets/connect-panel"
import { TargetCard } from "@/components/targets/target-card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { db } from "@/lib/db"
import { env } from "@/lib/env"
import { getConnectedTarget } from "@/lib/targets/current"
import { listTargets } from "@/lib/targets/service"

export const metadata: Metadata = { title: "Targets" }

export default function TargetsPage() {
  return (
    <Suspense fallback={<TargetsSkeleton />}>
      <Targets />
    </Suspense>
  )
}

function TargetsSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading targets">
      <Skeleton className="h-9 w-full rounded-full bg-card" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-80 rounded-2xl bg-card" />
        ))}
      </div>
    </div>
  )
}

async function Targets() {
  const [connected, targets] = [await getConnectedTarget(), listTargets(db)]
  const activeId = connected?.id ?? null

  return (
    <div className="flex flex-col gap-5">
      {targets.length > 0 && <ConnectPanel targets={targets} activeId={activeId} />}
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex flex-1 items-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0 text-sev-passed" aria-hidden />
          <span>
            Only our own sample apps and hosts on the allowlist can be tested:{" "}
            <span className="font-mono text-[0.8rem] text-foreground">{env().ALLOWED_TARGET_HOSTS.join(", ")}</span>
          </span>
        </p>
        <Button asChild className="rounded-full px-4">
          <Link href="/targets/new">
            <Plus />
            Add target
          </Link>
        </Button>
      </div>

      {targets.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {targets.map((t) => (
            <TargetCard key={t.id} target={t} active={t.id === activeId} />
          ))}
        </div>
      ) : (
        <EmptyState icon={Plus} title="No targets yet" action={{ href: "/targets/new", label: "Add a target" }}>
          Add the endpoint of an LLM, RAG or agent app running on this machine to start testing it.
        </EmptyState>
      )}
    </div>
  )
}
