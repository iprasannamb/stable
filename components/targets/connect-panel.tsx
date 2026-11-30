"use client"

import Link from "next/link"
import { useState } from "react"
import { LoaderCircle, MessagesSquare, Play, PlugZap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { PublicTarget } from "@/lib/targets/service"
import { cn } from "@/lib/utils"
import { StatusDot, TypeChip, typeLabel } from "./status"
import { useConnect } from "./use-connect"

/** Demo step 1: pick a target from the dropdown, click Connect, see a green status. */
export function ConnectPanel({ targets, activeId }: { targets: PublicTarget[]; activeId: string | null }) {
  const [selectedId, setSelectedId] = useState(activeId ?? targets[0].id)
  const { connect, connectingId, busy } = useConnect()
  const selected = targets.find((t) => t.id === selectedId) ?? targets[0]
  const active = targets.find((t) => t.id === activeId)
  const connected = active?.status === "online"
  const selectedIsActive = selected.id === active?.id && connected

  return (
    <section
      className="grid gap-5 rounded-2xl border border-border bg-card p-5 shadow-card md:p-6 lg:grid-cols-[1fr_auto]"
      aria-label="Connect to a target"
      data-testid="connect-panel"
    >
      <div className="flex min-w-0 flex-col gap-3">
        <h2 className="text-base font-semibold">Connect to a target</h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select value={selected.id} onValueChange={setSelectedId}>
            <SelectTrigger className="h-10 w-full sm:max-w-sm" aria-label="Target" data-testid="connect-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {targets.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  <StatusDot status={t.status} />
                  {t.name}
                  <span className="text-muted-foreground">· {typeLabel(t.type)}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button className="h-10 rounded-full px-6" onClick={() => connect(selected.id, selected.name)} disabled={busy} data-testid="connect-button">
            {connectingId ? <LoaderCircle className="animate-spin" /> : <PlugZap />}
            {connectingId ? "Connecting" : selectedIsActive ? "Reconnect" : "Connect"}
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">Connecting checks that the target answers, then makes it the one scans and the playground use.</p>
      </div>

      <div
        className={cn("flex min-w-0 items-center gap-4 rounded-xl px-4 py-3 lg:min-w-72", connected ? "bg-sev-passed/10" : "bg-raised")}
        data-testid="connection-status"
        aria-live="polite"
      >
        {active && <TypeChip type={active.type} />}
        <div className="min-w-0 flex-1">
          <p className={cn("flex items-center gap-2 text-sm font-semibold", connected ? "text-sev-passed" : "text-muted-foreground")}>
            <StatusDot status={connected ? "online" : active?.status === "offline" ? "offline" : "unknown"} />
            {connected ? "Connected" : "Not connected"}
          </p>
          <p className="truncate text-sm">{active ? active.name : "Pick a target and click Connect"}</p>
          {connected && active.latencyMs != null && <p className="text-xs text-muted-foreground">{active.latencyMs} ms response</p>}
        </div>
        {connected && (
          <div className="flex flex-col gap-1.5">
            <Button asChild size="sm" className="rounded-full">
              <Link href="/run">
                <Play />
                Run scan
              </Link>
            </Button>
            <Button asChild size="sm" variant="ghost" className="rounded-full">
              <Link href={`/playground?target=${active.id}`}>
                <MessagesSquare />
                Playground
              </Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
