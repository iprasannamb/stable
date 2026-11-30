"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { useState, useTransition } from "react"
import { ArrowRight, BookOpenText, Check, CircleX, ExternalLink, KeyRound, LoaderCircle, PlugZap, RotateCw, Settings2, ShieldCheck, Unplug, UsersRound, Wrench, Zap } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { RelativeTime } from "@/components/relative-time"
import { Button } from "@/components/ui/button"
import type { ConnectorErrorCode } from "@/lib/scanner/connector"
import type { PublicTarget } from "@/lib/targets/service"
import { cn } from "@/lib/utils"
import { appHref, StatusDot, TypeChip, typeLabel } from "./status"

export type ConnectTarget = Omit<PublicTarget, "credential"> & {
  lastScore: number | null
  docCount: number | null
  chunkCount: number | null
  credentialPrefix: string | null
  credentialLastUsed: Date | null
  revokedCredentials: number
}

type Health = {
  status: "online" | "offline"
  latencyMs: number | null
  httpStatus: number | null
  capability: { name?: string; type?: string; sandbox?: boolean; probe: "get" | "post"; credential?: "valid" | "none" } | null
  error?: string
  errorCode?: ConnectorErrorCode
}
type Check = { targetId: string; health: Health; connected: boolean; credential: { prefix: string } | null } | { targetId: string; failure: string }

const FIX_HINT: Record<ConnectorErrorCode, string> = {
  not_allowed: "Use a sandbox path or a localhost address. PromptShield refuses outside hosts by design.",
  invalid_url: "Check the endpoint in Settings, e.g. /api/sandbox/llm/chat or http://localhost:8000/chat.",
  timeout: "The app took too long to answer. Make sure it is running and not stuck, then try again.",
  network: "Nothing answered at that address. Start the app (npm run dev) or fix the port in Settings.",
  http: "The app answered with an error. Check its server log, then try again.",
  bad_response: "The app answered, but not in the expected JSON shape ({ response, retrievedDocIds, toolCalls }).",
  unauthorized: "The app refused PromptShield's credential. Reconnect to issue a fresh one.",
}

const CAPS: Record<string, { icon: typeof Wrench; text: (t: ConnectTarget) => string }[]> = {
  "jnnce-assistant": [
    { icon: UsersRound, text: () => "Students only · own login and session" },
    { icon: ShieldCheck, text: () => "Hidden system prompt with fake canary" },
    { icon: Wrench, text: () => "4 ERP tools: record lookup, refund, delete, email" },
  ],
  "jnnce-knowledge-portal": [
    { icon: UsersRound, text: () => "Students and staff · role-based retrieval" },
    { icon: BookOpenText, text: (t) => `${t.docCount ?? 0} documents · ${t.chunkCount ?? 0} embedded chunks` },
    { icon: ShieldCheck, text: () => "Public, staff and confidential access" },
  ],
}

/** One-click connect for the sample apps, with a readable connection check and a clear handoff to scanning. */
export function ConnectWorkspace({ targets, activeId }: { targets: ConnectTarget[]; activeId: string | null }) {
  const router = useRouter()
  const reduce = useReducedMotion()
  const [checking, setChecking] = useState<string | null>(null)
  const [check, setCheck] = useState<Check | null>(null)
  const [, startTransition] = useTransition()
  const active = targets.find((t) => t.id === activeId && t.connection === "connected") ?? null
  const shown = check ? targets.find((t) => t.id === check.targetId) : active

  async function connect(t: ConnectTarget) {
    setChecking(t.id)
    setCheck(null)
    try {
      const res = await fetch(`/api/targets/${t.id}/connect`, { method: "POST" })
      const body = (await res.json()) as { connected?: boolean; health?: Health; credential?: { prefix: string } | null; error?: string }
      setCheck(res.ok && body.health ? { targetId: t.id, health: body.health, connected: !!body.connected, credential: body.credential ?? null } : { targetId: t.id, failure: body.error ?? "The connection check failed." })
      startTransition(() => router.refresh())
    } catch {
      setCheck({ targetId: t.id, failure: "Couldn't reach PromptShield's server. Is it still running?" })
    } finally {
      setChecking(null)
    }
  }

  async function disconnect(t: ConnectTarget) {
    const res = await fetch(`/api/targets/${t.id}/disconnect`, { method: "POST" })
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    if (!res.ok) return toast.error(body.error ?? "Couldn't disconnect.")
    toast.success(`Disconnected ${t.name}`, { description: "Credential revoked. Testing and Knowledge Base access are off; data and reports are kept." })
    setCheck(null)
    startTransition(() => router.refresh())
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {targets.map((t, i) => {
          const isActive = t.connection === "connected"
          const busy = checking === t.id
          const app = appHref(t)
          return (
            <motion.article
              key={t.id}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: reduce ? 0 : i * 0.06, duration: 0.35 }}
              className={cn(
                "relative flex flex-col gap-5 overflow-hidden rounded-2xl border bg-card p-5 shadow-card transition-colors sm:p-6",
                isActive ? "border-sev-passed/50 ring-1 ring-sev-passed/25" : "border-border",
              )}
              data-testid={`target-${t.id}`}
            >
              {isActive && <span className="absolute inset-x-0 top-0 h-0.5 bg-sev-passed" aria-hidden />}
              <header className="flex items-start gap-4">
                <TypeChip type={t.type} className="size-12 [&_svg]:size-5" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-semibold tracking-tight">{t.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {typeLabel(t.type)}
                    {t.builtin ? " · sample app" : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className={cn("text-2xl leading-none font-semibold tabular-nums", t.lastScore == null ? "text-muted-foreground" : t.lastScore >= 80 ? "text-sev-passed" : t.lastScore >= 50 ? "text-sev-medium" : "text-sev-critical")}>
                    {t.lastScore ?? "—"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">last score</p>
                </div>
              </header>

              <ul className="grid gap-2 text-sm">
                {(CAPS[t.id] ?? [{ icon: Zap, text: () => t.description || "Custom target" }]).map(({ icon: Icon, text }) => (
                  <li key={text(t)} className="flex items-center gap-2.5 text-muted-foreground">
                    <Icon className="size-4 shrink-0 text-primary" aria-hidden /> {text(t)}
                  </li>
                ))}
              </ul>

              <div className="mt-auto flex flex-wrap items-center gap-2" data-testid="health">
                <span className={cn("mr-auto flex items-center gap-2 text-sm", isActive && "font-medium text-sev-passed")}>
                  <StatusDot status={isActive ? "online" : t.status === "offline" ? "offline" : "unknown"} />
                  {isActive ? "Connected" : t.connection === "disconnected" ? "Disconnected" : "Not connected"}
                  {t.lastCheckedAt && (
                    <span className="font-normal text-muted-foreground">
                      · checked <RelativeTime date={t.lastCheckedAt} />
                    </span>
                  )}
                </span>
                {app && (
                  <Button asChild variant="ghost" size="sm" className="rounded-full">
                    <Link href={app}>
                      Open app <ExternalLink />
                    </Link>
                  </Button>
                )}
                <Button asChild variant="ghost" size="icon-sm" className="rounded-full" aria-label={`Settings for ${t.name}`}>
                  <Link href={`/targets/${t.id}`}>
                    <Settings2 />
                  </Link>
                </Button>
                {isActive ? (
                  <>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" className="rounded-full" data-testid={`disconnect-${t.id}`}>
                          <Unplug /> Disconnect
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Disconnect {t.name}?</AlertDialogTitle>
                          <AlertDialogDescription>
                            PromptShield&apos;s credential for this app is revoked immediately. Scans and PromptShield&apos;s Knowledge Base access stop until you reconnect. The app&apos;s data, past runs, findings and reports are kept.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Stay connected</AlertDialogCancel>
                          <AlertDialogAction onClick={() => disconnect(t)} data-testid={`confirm-disconnect-${t.id}`}>
                            Disconnect and revoke
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    <Button asChild className="rounded-full px-4" data-testid={`scan-${t.id}`}>
                      <Link href={`/run?target=${t.id}`}>
                        Scan <ArrowRight />
                      </Link>
                    </Button>
                  </>
                ) : (
                  <Button className="rounded-full px-5" onClick={() => connect(t)} disabled={!!checking} data-testid={`connect-${t.id}`}>
                    {busy ? <LoaderCircle className="animate-spin" /> : t.connection === "disconnected" ? <RotateCw /> : <PlugZap />}
                    {busy ? "Connecting" : t.connection === "disconnected" ? "Reconnect" : "Connect"}
                  </Button>
                )}
              </div>
              <p className="-mt-2 flex items-center gap-1.5 font-mono text-[0.7rem] text-muted-foreground" data-testid={`credential-${t.id}`}>
                <KeyRound className="size-3" aria-hidden />
                {t.credentialPrefix ? `${t.credentialPrefix}… active` : "no active credential"}
                {t.credentialLastUsed && (
                  <>
                    {" "}
                    · used <RelativeTime date={t.credentialLastUsed} />
                  </>
                )}
                {t.revokedCredentials > 0 && ` · ${t.revokedCredentials} revoked`}
              </p>
            </motion.article>
          )
        })}
      </div>

      <ConnectionCheck target={shown ?? null} check={check} checking={checking ? targets.find((t) => t.id === checking) ?? null : null} onRetry={(t) => connect(t)} />
    </div>
  )
}

function ConnectionCheck({ target, check, checking, onRetry }: { target: ConnectTarget | null; check: Check | null; checking: ConnectTarget | null; onRetry: (t: ConnectTarget) => void }) {
  const reduce = useReducedMotion()
  if (checking)
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-border bg-card p-5 shadow-card" aria-live="polite" data-testid="connection-status">
        <LoaderCircle className="size-5 animate-spin text-primary" />
        <p className="text-sm">
          Connecting <span className="font-medium">{checking.name}</span>: issuing a credential, then checking allowlist, reachability and the capability probe…
        </p>
      </section>
    )

  if (!target)
    return (
      <section className="rounded-2xl border border-dashed border-border bg-card/60 p-5 text-sm text-muted-foreground" data-testid="connection-status">
        Pick a sample app above and click <span className="font-medium text-foreground">Connect</span>. The app issues PromptShield a credential; PromptShield checks the app is allowed, reachable and accepts it, then enables testing.
      </section>
    )

  const failure = check && "failure" in check ? check.failure : null
  const health = check && "health" in check ? check.health : null
  const ok = failure ? false : health ? health.status === "online" : target.connection === "connected"
  const credential = check && "credential" in check ? check.credential?.prefix : target.credentialPrefix
  const code = health?.errorCode
  const steps = [
    { label: "Endpoint allowed", detail: target.endpoint, pass: code !== "not_allowed" && code !== "invalid_url" },
    { label: "Reachable", detail: health?.latencyMs != null ? `${health.latencyMs} ms` : target.latencyMs != null ? `${target.latencyMs} ms` : "", pass: ok || code === "http" || code === "bad_response" },
    { label: "Credential accepted", detail: credential ? `${credential}…` : "", pass: ok || !["unauthorized", "not_allowed", "invalid_url", "network", "timeout"].includes(code ?? "") },
    { label: "Capability probe", detail: health?.capability ? `${health.capability.name ?? "Unnamed app"} · ${health.capability.type ?? "?"}${health.capability.sandbox ? " · sandbox" : ""}` : "", pass: ok },
    { label: "Ready to scan", detail: ok ? "Testing enabled" : "", pass: ok },
  ]
  const firstFail = steps.findIndex((s) => !s.pass)

  return (
    <section className={cn("rounded-2xl border bg-card p-5 shadow-card", ok ? "border-sev-passed/40" : "border-destructive/40")} aria-live="polite" data-testid="connection-status">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto flex items-center gap-2 text-base font-semibold">
          {ok ? <Check className="size-5 text-sev-passed" /> : <CircleX className="size-5 text-destructive" />}
          {ok ? `Connected to ${target.name}` : `Couldn't connect to ${target.name}`}
        </h2>
        {ok ? (
          <Button asChild className="rounded-full px-5">
            <Link href={`/run?target=${target.id}`}>
              Scan this target <ArrowRight />
            </Link>
          </Button>
        ) : (
          <Button variant="outline" className="rounded-full" onClick={() => onRetry(target)}>
            Try again
          </Button>
        )}
      </div>
      <ol className="mt-4 grid gap-2 sm:grid-cols-5">
        <AnimatePresence>
          {steps.map((s, i) => {
            const state = firstFail === -1 || i < firstFail ? "pass" : i === firstFail ? "fail" : "skip"
            return (
              <motion.li
                key={s.label}
                initial={reduce ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: reduce ? 0 : i * 0.12 }}
                className={cn("rounded-xl px-3 py-2.5 text-sm", state === "pass" ? "bg-sev-passed/10" : state === "fail" ? "bg-destructive/10" : "bg-raised opacity-60")}
              >
                <p className="flex items-center gap-1.5 font-medium">
                  {state === "pass" ? <Check className="size-4 text-sev-passed" /> : state === "fail" ? <CircleX className="size-4 text-destructive" /> : <span className="size-4" />}
                  {s.label}
                </p>
                {s.detail && state !== "skip" && <p className="mt-0.5 truncate pl-5.5 font-mono text-xs text-muted-foreground">{s.detail}</p>}
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ol>
      {!ok && (
        <div className="mt-4 rounded-xl bg-raised p-3 text-sm">
          <p className="font-medium">{failure ?? health?.error ?? "The target didn't answer."}</p>
          <p className="mt-1 text-muted-foreground">
            How to fix: {code ? FIX_HINT[code] : "Check the app is running, then try again."}{" "}
            <Link href={`/targets/${target.id}`} className="text-primary underline-offset-4 hover:underline">
              Open settings
            </Link>
          </p>
        </div>
      )}
    </section>
  )
}
