"use client"

import Link from "next/link"
import { LoaderCircle, MessagesSquare, Pencil, PlugZap } from "lucide-react"
import { RelativeTime } from "@/components/relative-time"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { PublicTarget } from "@/lib/targets/service"
import { cn } from "@/lib/utils"
import { STATUS_LABEL, StatusDot, TypeChip, typeLabel } from "./status"
import { useConnect } from "./use-connect"

export function TargetCard({ target, active }: { target: PublicTarget; active: boolean }) {
  const { connect, connectingId, busy } = useConnect()
  const connecting = connectingId === target.id
  const connected = active && target.status === "online"
  const roles = Object.keys(target.testCredentials)

  return (
    <article
      data-testid={`target-${target.id}`}
      className={cn(
        "flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-card transition-colors",
        connected ? "border-sev-passed/40" : "border-border",
      )}
    >
      <header className="flex items-start gap-3">
        <TypeChip type={target.type} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold">{target.name}</h2>
            {connected && (
              <Badge className="bg-sev-passed/15 text-sev-passed" data-testid="connected-badge">
                Connected
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {typeLabel(target.type)}
            {target.builtin && " · sample app"}
          </p>
        </div>
        <Button asChild variant="ghost" size="icon" className="rounded-full" aria-label={`Edit ${target.name}`}>
          <Link href={`/targets/${target.id}`}>
            <Pencil className="size-4" />
          </Link>
        </Button>
      </header>

      {target.description && <p className="-mt-1 text-sm text-muted-foreground">{target.description}</p>}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl bg-raised p-4 text-sm">
        <dt className="text-muted-foreground">Endpoint</dt>
        <dd className="truncate font-mono text-[0.8rem]" title={target.endpoint}>
          {target.endpoint}
        </dd>
        <dt className="text-muted-foreground">Model</dt>
        <dd className="truncate">
          {target.provider === "auto" ? "Auto (Groq → Gemini)" : target.provider === "groq" ? "Groq" : "Gemini"}
          {target.model !== "default" && <span className="font-mono text-[0.8rem]"> · {target.model}</span>}
          <span className="text-muted-foreground"> · temp {target.temperature}</span>
        </dd>
        <dt className="text-muted-foreground">Credentials</dt>
        <dd>{roles.length ? roles.join(", ") : <span className="text-muted-foreground">None (intern only)</span>}</dd>
        <dt className="text-muted-foreground">Secure Mode</dt>
        <dd>{target.secureModeDefault ? "On by default" : "Off by default"}</dd>
      </dl>

      <footer className="mt-auto flex flex-col gap-3">
        <div className="flex min-w-0 items-center gap-2 whitespace-nowrap text-sm" data-testid="health">
          <StatusDot status={target.status} />
          <span className="font-medium">{STATUS_LABEL[target.status]}</span>
          {target.latencyMs != null && target.status === "online" && <span className="text-muted-foreground">{target.latencyMs} ms</span>}
          {target.lastCheckedAt && (
            <span className="truncate text-muted-foreground">
              · checked <RelativeTime date={target.lastCheckedAt} />
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2 [&>*]:flex-1">
          <Button
            variant={connected ? "outline" : "default"}
            size="sm"
            className="rounded-full"
            onClick={() => connect(target.id, target.name)}
            disabled={busy}
          >
            {connecting ? <LoaderCircle className="animate-spin" /> : <PlugZap />}
            {connecting ? "Connecting" : connected ? "Reconnect" : "Connect"}
          </Button>
          <Button asChild size="sm" variant="secondary" className="rounded-full">
            <Link href={`/playground?target=${target.id}`}>
              <MessagesSquare />
              Playground
            </Link>
          </Button>
        </div>
      </footer>
    </article>
  )
}
