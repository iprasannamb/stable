import type { Metadata } from "next"
import { Suspense } from "react"
import { desc, eq } from "drizzle-orm"
import Link from "next/link"
import { Plus, ShieldCheck } from "lucide-react"
import { ConnectWorkspace } from "@/components/targets/connect-workspace"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { connectionInfo } from "@/lib/apps/connections"
import { requireUser } from "@/lib/auth/dal"
import { db, schema } from "@/lib/db"
import { getConnectedTarget } from "@/lib/targets/current"
import { listTargets } from "@/lib/targets/service"

export const metadata: Metadata = { title: "Connect" }

export default function TargetsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading targets">
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-64 rounded-2xl bg-card" />
            <Skeleton className="h-64 rounded-2xl bg-card" />
          </div>
          <Skeleton className="h-24 rounded-2xl bg-card" />
        </div>
      }
    >
      <Targets />
    </Suspense>
  )
}

async function Targets() {
  await requireUser("admin")
  const connected = await getConnectedTarget()
  const lastScore = new Map<string, number | null>()
  for (const r of db.select({ targetId: schema.runs.targetId, score: schema.runs.score }).from(schema.runs).where(eq(schema.runs.status, "completed")).orderBy(desc(schema.runs.startedAt)).all())
    if (!lastScore.has(r.targetId)) lastScore.set(r.targetId, r.score)
  const docCount = db.select({ id: schema.kbDocuments.id }).from(schema.kbDocuments).all().length
  const chunkCount = db.select({ id: schema.kbChunks.id }).from(schema.kbChunks).all().length
  // listTargets never includes the live credential (toPublic nulls it), so it is safe to spread.
  const targets = listTargets(db).map((t) => {
    const info = connectionInfo(db, t.id)
    const rag = t.type === "rag" && t.builtin
    return {
      ...t,
      lastScore: lastScore.get(t.id) ?? null,
      docCount: rag ? docCount : null,
      chunkCount: rag ? chunkCount : null,
      credentialPrefix: info.credential?.prefix ?? null,
      credentialLastUsed: info.credential?.lastUsedAt ?? null,
      revokedCredentials: info.revokedCredentials,
    }
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0 text-sev-passed" aria-hidden />
          Deliberately vulnerable sample apps with simulated data. Connecting issues PromptShield a credential; disconnecting revokes it and keeps all data and reports.
        </p>
        <Button asChild className="h-9 rounded-xl" data-testid="add-connection">
          <Link href="/targets/new">
            <Plus /> Add connection
          </Link>
        </Button>
      </div>
      <ConnectWorkspace targets={targets} activeId={connected?.id ?? null} />
    </div>
  )
}
