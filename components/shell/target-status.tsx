import Link from "next/link"
import { StatusDot } from "@/components/targets/status"
import { getConnectedTarget } from "@/lib/targets/current"

/** Header badge: the connected target, or a prompt to connect one. Links to the Connect page. */
export async function TargetStatus() {
  const target = await getConnectedTarget()
  const connected = target?.status === "online"

  return (
    <Link
      href="/targets"
      data-testid="target-status"
      aria-label={connected ? `Connected to ${target.name}` : "Not connected. Connect a target."}
      className="flex h-9 max-w-[16rem] items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm transition-colors hover:bg-accent"
    >
      <StatusDot status={connected ? "online" : target?.status === "offline" ? "offline" : "unknown"} />
      {connected ? (
        <>
          <span className="hidden truncate font-medium sm:inline">{target.name}</span>
          <span className="shrink-0 text-sev-passed">Connected</span>
        </>
      ) : (
        <span className="text-muted-foreground">Not connected</span>
      )}
    </Link>
  )
}

export function TargetStatusSkeleton() {
  return <div className="h-9 w-40 animate-pulse rounded-full border border-border bg-card" aria-hidden />
}
