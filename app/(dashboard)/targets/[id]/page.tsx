import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { eq } from "drizzle-orm"
import { TargetForm } from "@/components/targets/target-form"
import { Skeleton } from "@/components/ui/skeleton"
import { db, schema } from "@/lib/db"
import { toPublic } from "@/lib/targets/service"

export const metadata: Metadata = { title: "Edit target" }

export default function EditTargetPage({ params }: PageProps<"/targets/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl bg-card" aria-label="Loading target" />}>
      <EditTarget params={params} />
    </Suspense>
  )
}

async function EditTarget({ params }: Pick<PageProps<"/targets/[id]">, "params">) {
  const { id } = await params
  const row = db.select().from(schema.targets).where(eq(schema.targets.id, id)).get()
  if (!row) notFound()
  return <TargetForm target={toPublic(row)} />
}
