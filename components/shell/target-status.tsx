import Link from "next/link"
import { cookies } from "next/headers"
import { eq } from "drizzle-orm"
import { db, schema } from "@/lib/db"
import { ACTIVE_TARGET_COOKIE } from "@/lib/targets/active"
import { StatusDot, STATUS_LABEL } from "@/components/targets/status"

/** Header badge: the active target (chosen on the Targets page) and its last health-check result. */
export async function TargetStatus() {
  const activeId = (await cookies()).get(ACTIVE_TARGET_COOKIE)?.value
  const target =
    (activeId && db.select().from(schema.targets).where(eq(schema.targets.id, activeId)).get()) ||
    db.select().from(schema.targets).orderBy(schema.targets.createdAt).limit(1).get()

  return (
    <Link
      href="/targets"
      data-testid="target-status"
      aria-label={target ? `Active target: ${target.name}, ${STATUS_LABEL[target.status]}` : "No target. Add one."}
      className="flex h-9 max-w-[16rem] items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm transition-colors hover:bg-accent"
    >
      {target ? (
        <>
          <StatusDot status={target.status} />
          <span className="hidden truncate font-medium sm:inline">{target.name}</span>
          <span className="shrink-0 text-muted-foreground">{STATUS_LABEL[target.status]}</span>
        </>
      ) : (
        <span className="text-muted-foreground">No target</span>
      )}
    </Link>
  )
}

export function TargetStatusSkeleton() {
  return <div className="h-9 w-40 animate-pulse rounded-full border border-border bg-card" aria-hidden />
}
