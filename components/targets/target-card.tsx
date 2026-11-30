"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { Activity, Check, LoaderCircle, MessagesSquare, Pencil } from "lucide-react"
import { toast } from "sonner"
import { RelativeTime } from "@/components/relative-time"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { setActiveTargetCookie } from "@/lib/targets/active"
import type { PublicTarget } from "@/lib/targets/service"
import { cn } from "@/lib/utils"
import { STATUS_LABEL, StatusDot, TypeChip, typeLabel } from "./status"

type Health = { status: "online" | "offline"; latencyMs: number | null; error?: string; capability: { name?: string; probe: string } | null }

export function TargetCard({ target, active }: { target: PublicTarget; active: boolean }) {
  const router = useRouter()
  const [checking, setChecking] = useState(false)
  const [pending, startTransition] = useTransition()

  async function check() {
    setChecking(true)
    try {
      const res = await fetch(`/api/targets/${target.id}/health`, { method: "POST" })
      const body = (await res.json()) as Health & { error?: string }
      if (!res.ok) toast.error(body.error ?? "Health check failed.")
      else if (body.status === "online") toast.success(`${target.name} is online`, { description: `Answered in ${body.latencyMs} ms` })
      else toast.error(`${target.name} is offline`, { description: body.error })
      startTransition(() => router.refresh())
    } catch {
      toast.error("Couldn't reach PromptShield's server. Is it still running?")
    } finally {
      setChecking(false)
    }
  }

  function makeActive() {
    setActiveTargetCookie(target.id)
    toast.success(`${target.name} is now the active target`)
    startTransition(() => router.refresh())
  }

  const roles = Object.keys(target.testCredentials)
  const busy = checking || pending

  return (
    <article
      data-testid={`target-${target.id}`}
      className={cn(
        "flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-card transition-colors",
        active ? "border-primary/40" : "border-border",
      )}
    >
      <header className="flex items-start gap-3">
        <TypeChip type={target.type} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold">{target.name}</h2>
            {active && (
              <Badge className="bg-primary/15 text-primary" data-testid="active-badge">
                Active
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
              · <RelativeTime date={target.lastCheckedAt} />
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2 [&>*]:flex-1">
          <Button variant="outline" size="sm" className="rounded-full" onClick={check} disabled={busy}>
            {checking ? <LoaderCircle className="animate-spin" /> : <Activity />}
            {checking ? "Checking" : "Check health"}
          </Button>
          {active ? (
            <Button asChild size="sm" className="rounded-full">
              <Link href={`/playground?target=${target.id}`}>
                <MessagesSquare />
                Open playground
              </Link>
            </Button>
          ) : (
            <Button size="sm" variant="secondary" className="rounded-full" onClick={makeActive} disabled={busy}>
              <Check />
              Use this target
            </Button>
          )}
        </div>
      </footer>
    </article>
  )
}
