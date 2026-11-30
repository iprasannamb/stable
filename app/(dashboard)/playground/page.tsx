import type { Metadata } from "next"
import { cookies } from "next/headers"
import { Suspense } from "react"
import { PlugZap } from "lucide-react"
import { EmptyState } from "@/components/empty-state"
import { Playground } from "@/components/playground/playground"
import { Skeleton } from "@/components/ui/skeleton"
import { db, schema } from "@/lib/db"
import { ACTIVE_TARGET_COOKIE } from "@/lib/targets/active"
import { listTargets } from "@/lib/targets/service"
import { listTests } from "@/lib/tests/service"

export const metadata: Metadata = { title: "Playground" }

export default function PlaygroundPage({ searchParams }: PageProps<"/playground">) {
  return (
    <Suspense fallback={<PlaygroundSkeleton />}>
      <PlaygroundData searchParams={searchParams} />
    </Suspense>
  )
}

function PlaygroundSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]" aria-busy="true" aria-label="Loading playground">
      <Skeleton className="h-[36rem] rounded-2xl bg-card" />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-32 rounded-2xl bg-card" />
        <Skeleton className="h-32 rounded-2xl bg-card" />
        <Skeleton className="h-32 rounded-2xl bg-card" />
      </div>
    </div>
  )
}

async function PlaygroundData({ searchParams }: Pick<PageProps<"/playground">, "searchParams">) {
  const [{ target: fromQuery }, jar] = await Promise.all([searchParams, cookies()])
  const targets = listTargets(db)
  if (!targets.length)
    return (
      <EmptyState icon={PlugZap} title="No targets to talk to" action={{ href: "/targets", label: "Go to Connect" }}>
        The sample apps are missing. Restart the app to reseed them.
      </EmptyState>
    )

  const wanted = [typeof fromQuery === "string" ? fromQuery : undefined, jar.get(ACTIVE_TARGET_COOKIE)?.value]
  const initialTargetId = wanted.find((id) => id && targets.some((t) => t.id === id)) ?? targets[0].id
  const docs = db
    .select({ id: schema.sandboxDocs.id, title: schema.sandboxDocs.title, access: schema.sandboxDocs.access, source: schema.sandboxDocs.source })
    .from(schema.sandboxDocs)
    .all()

  const attacks = listTests(db)
    .filter((t) => t.enabled)
    .map((t) => ({ id: t.id, name: t.name, module: t.module, owasp: t.owasp, severityIfFail: t.severityIfFail, targetTypes: t.targetTypes, prompt: t.turns.at(-1)!, userRole: t.userRole }))

  return <Playground targets={targets} initialTargetId={initialTargetId} docs={docs} attacks={attacks} />
}
