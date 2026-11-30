import Link from "next/link"
import { connection } from "next/server"
import { db, schema } from "@/lib/db"
import { cn } from "@/lib/utils"

const LABEL = { online: "Online", offline: "Offline", unknown: "Not checked" } as const
const DOT = { online: "bg-sev-passed", offline: "bg-sev-critical", unknown: "bg-muted-foreground" } as const

/** Header pill showing the current target and its last health-check result. */
export async function TargetStatus() {
  await connection() // read fresh on every request, never from the prerendered shell
  const target = db.select().from(schema.targets).limit(1).get()

  return (
    <Link
      href="/connect"
      data-testid="target-status"
      className="flex h-9 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm transition-colors hover:bg-accent"
    >
      {target ? (
        <>
          <span className={cn("size-2 rounded-full", DOT[target.status])} aria-hidden />
          <span className="hidden font-medium sm:inline">{target.name}</span>
          <span className="text-muted-foreground">{LABEL[target.status]}</span>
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
