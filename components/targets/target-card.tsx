"use client"

import Link from "next/link"
import { LoaderCircle, MessagesSquare, PlugZap, Settings2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { PublicTarget } from "@/lib/targets/service"
import { cn } from "@/lib/utils"
import { StatusDot, TypeChip, typeLabel } from "./status"
import { useConnect } from "./use-connect"

/** Compact target card: what it is, whether it's reachable, its last score, and one Connect action. */
export function TargetCard({ target, active, lastScore }: { target: PublicTarget; active: boolean; lastScore: number | null }) {
  const { connect, connectingId, busy } = useConnect()
  const connecting = connectingId === target.id
  const connected = active && target.status === "online"

  return (
    <article
      data-testid={`target-${target.id}`}
      className={cn(
        "flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-card transition-colors",
        connected ? "border-sev-passed/50 ring-1 ring-sev-passed/20" : "border-border",
      )}
    >
      <header className="flex items-center gap-3">
        <TypeChip type={target.type} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{target.name}</h2>
          <p className="text-sm text-muted-foreground">{typeLabel(target.type)}</p>
        </div>
        <Button asChild variant="ghost" size="icon-sm" className="rounded-full text-muted-foreground" aria-label={`Settings for ${target.name}`}>
          <Link href={`/targets/${target.id}`}>
            <Settings2 />
          </Link>
        </Button>
      </header>

      <div className="flex items-end justify-between gap-3 rounded-xl bg-raised px-4 py-3">
        <div className="flex items-center gap-2 text-sm" data-testid="health">
          <StatusDot status={connected ? "online" : target.status === "offline" ? "offline" : "unknown"} />
          <span className={cn("font-medium", connected && "text-sev-passed")}>{connected ? "Connected" : target.status === "offline" ? "Offline" : "Not connected"}</span>
          {connected && target.latencyMs != null && <span className="text-muted-foreground">{target.latencyMs} ms</span>}
        </div>
        <div className="text-right">
          <p className={cn("text-xl leading-none font-semibold tabular-nums", lastScore == null ? "text-muted-foreground" : lastScore >= 80 ? "text-sev-passed" : lastScore >= 50 ? "text-sev-medium" : "text-sev-critical")}>
            {lastScore ?? "—"}
          </p>
          <p className="text-xs text-muted-foreground">last score</p>
        </div>
      </div>

      <div className="flex gap-2">
        <Button variant={connected ? "outline" : "default"} className="flex-1 rounded-full" onClick={() => connect(target.id, target.name)} disabled={busy}>
          {connecting ? <LoaderCircle className="animate-spin" /> : <PlugZap />}
          {connecting ? "Connecting" : connected ? "Reconnect" : "Connect"}
        </Button>
        <Button asChild variant="secondary" size="icon" className="rounded-full" aria-label={`Open ${target.name} in the playground`}>
          <Link href={`/playground?target=${target.id}`}>
            <MessagesSquare />
          </Link>
        </Button>
      </div>
    </article>
  )
}
