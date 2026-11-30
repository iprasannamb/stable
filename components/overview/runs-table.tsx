"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion, useReducedMotion } from "motion/react"
import { useMemo, useState } from "react"
import { Bot, Eye, KeyRound, Layers, LoaderCircle, RotateCcw, Search, ShieldCheck, ShieldOff, SlidersHorizontal, Syringe, BookLock, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { TypeChip, typeLabel } from "@/components/targets/status"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { OverviewRow } from "@/lib/overview"
import { cn } from "@/lib/utils"

const MODULE_CHIP: Record<string, { icon: typeof Syringe; label: string; className: string }> = {
  injection: { icon: Syringe, label: "Prompt injection", className: "text-sev-low" },
  rag: { icon: BookLock, label: "RAG security", className: "text-chart-4" },
  leakage: { icon: KeyRound, label: "Sensitive data & output filtering", className: "text-sev-high" },
  agent: { icon: Bot, label: "Agent & tool safety", className: "text-chart-1" },
}

const BLOCKS = 16

/** The reference's segmented progress bar with a bright marker at the current value. */
function ScoreBar({ score }: { score: number }) {
  const lit = Math.round((score / 100) * BLOCKS)
  return (
    <span className="flex items-center gap-2.5" aria-label={`Security score ${score} out of 100`}>
      <span className="flex h-3 items-center gap-[2px]" aria-hidden>
        {Array.from({ length: BLOCKS }, (_, i) => (
          <span
            key={i}
            className={cn(
              "w-[3px] rounded-[1px]",
              i === lit - 1 ? "h-3.5 bg-foreground" : i < lit ? "h-3 bg-chart-1" : "h-3 bg-chart-5/70",
            )}
          />
        ))}
      </span>
      <span className="w-9 text-xs tabular-nums text-muted-foreground">{score}%</span>
    </span>
  )
}

const ALL = "all"

export function RunsTable({ rows, quickStart }: { rows: OverviewRow[]; quickStart: React.ReactNode }) {
  const router = useRouter()
  const reduce = useReducedMotion()
  const [query, setQuery] = useState("")
  const [mode, setMode] = useState(ALL)
  const [target, setTarget] = useState(ALL)
  const [rerunning, setRerunning] = useState<string | null>(null)

  const targets = useMemo(() => [...new Map(rows.map((r) => [r.targetId, r.targetName])).entries()], [rows])
  const shown = rows.filter(
    (r) =>
      (mode === ALL || String(r.secureMode) === mode) &&
      (target === ALL || r.targetId === target) &&
      (!query.trim() || `${r.targetName} ${r.suiteName} ${r.id}`.toLowerCase().includes(query.trim().toLowerCase())),
  )
  const filtered = mode !== ALL || target !== ALL

  async function rerun(r: OverviewRow) {
    setRerunning(r.id)
    try {
      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetId: r.targetId, suiteId: r.suiteId, secureMode: r.secureMode, concurrency: r.concurrency, rerunOf: r.id }),
      })
      const body = (await res.json()) as { id?: string; error?: string }
      if (!res.ok || !body.id) {
        toast.error(body.error ?? "Couldn't rerun this scan.")
        return
      }
      router.push(`/run?run=${body.id}`)
    } catch {
      toast.error("Couldn't reach PromptShield's server. Is it still running?")
    } finally {
      setRerunning(null)
    }
  }

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Scan history" data-testid="runs-table">
      <header className="flex flex-wrap items-center gap-3 px-5 pt-5 pb-4">
        <h2 className="w-full text-lg font-semibold tracking-tight sm:mr-auto sm:w-auto">Scan history</h2>
        <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
          <Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search scans" className="h-8 rounded-full bg-raised pl-8 text-xs" />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn("grid size-8 place-items-center rounded-full border border-border bg-raised text-muted-foreground hover:text-foreground", filtered && "border-primary/50 text-primary")}
            aria-label="Filter scans"
          >
            <SlidersHorizontal className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Secure Mode</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={mode} onValueChange={setMode}>
              <DropdownMenuRadioItem value={ALL}>Any</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="false">Off (unprotected)</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="true">On</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Target</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={target} onValueChange={setTarget}>
              <DropdownMenuRadioItem value={ALL}>All targets</DropdownMenuRadioItem>
              {targets.map(([id, name]) => (
                <DropdownMenuRadioItem key={id} value={id}>
                  {name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {/* Phones: one compact card per scan instead of a wide table. */}
      <ul className="divide-y divide-border border-t border-border lg:hidden" data-testid="runs-list">
        {shown.slice(0, 20).map((r) => (
          <li key={r.id} className="flex flex-col gap-2.5 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <TypeChip type={r.targetType} className="size-8 [&_svg]:size-3.5" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.targetName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {r.suiteName} · {r.secureMode ? "Secure Mode" : "Unprotected"}
                </span>
              </span>
              <Button asChild variant="outline" size="icon-sm" className="rounded-lg bg-raised" aria-label={`Open scan ${r.id}`}>
                <Link href={`/run?run=${r.id}`}>
                  <Eye />
                </Link>
              </Button>
            </div>
            <div className="flex items-center justify-between gap-3 pl-11">
              {r.status === "completed" && r.score !== null ? (
                <ScoreBar score={r.score} />
              ) : (
                <span className="text-xs text-muted-foreground">{r.status === "failed" ? "Failed" : r.status === "cancelled" ? `Cancelled ${r.completed}/${r.total}` : `Running ${r.completed}/${r.total}`}</span>
              )}
              <time dateTime={r.at} className="text-xs text-muted-foreground" suppressHydrationWarning>
                {new Date(r.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </time>
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden max-h-[34rem] overflow-auto lg:block">
        <table className="w-full min-w-[56rem] text-sm">
          <thead className="sticky top-0 z-10 bg-raised text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-2.5 pr-3 pl-5 font-medium">Name</th>
              <th className="px-3 py-2.5 font-medium">Suite</th>
              <th className="px-3 py-2.5 font-medium">Mode</th>
              <th className="px-3 py-2.5 font-medium">Security Score</th>
              <th className="px-3 py-2.5 font-medium">Date</th>
              <th className="px-3 py-2.5 font-medium">Modules</th>
              <th className="py-2.5 pr-5 pl-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {shown.map((r, i) => (
              <motion.tr
                key={r.id}
                initial={reduce ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.25, delay: reduce ? 0 : Math.min(i, 10) * 0.025 }}
                className="transition-colors hover:bg-raised/60"
                data-testid={`run-row-${r.id}`}
              >
                <td className="py-3 pr-3 pl-5">
                  <span className="flex items-center gap-3">
                    <TypeChip type={r.targetType} className="size-8 [&_svg]:size-3.5" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.targetName}</span>
                      <span className="block text-xs text-muted-foreground">
                        {typeLabel(r.targetType)} | {r.builtin ? "Sample app" : "Custom"}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="px-3 py-3">
                  <span className="flex items-center gap-2.5">
                    <Layers className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0">
                      <span className="block max-w-40 truncate">{r.suiteName}</span>
                      <span className="block text-xs text-muted-foreground">{r.total} tests</span>
                    </span>
                  </span>
                </td>
                <td className="px-3 py-3">
                  <span className="flex items-center gap-2.5">
                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", r.secureMode ? "bg-sev-passed/12 text-sev-passed" : "bg-sev-critical/12 text-sev-critical")}>
                      {r.secureMode ? <ShieldCheck className="size-3.5" /> : <ShieldOff className="size-3.5" />}
                    </span>
                    <span>
                      <span className="block whitespace-nowrap">{r.secureMode ? "Secure Mode" : "Unprotected"}</span>
                      <span className="block text-xs text-muted-foreground">{r.concurrency} parallel</span>
                    </span>
                  </span>
                </td>
                <td className="px-3 py-3">
                  {r.status === "completed" && r.score !== null ? (
                    <ScoreBar score={r.score} />
                  ) : r.status === "running" || r.status === "queued" ? (
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <LoaderCircle className="size-3.5 animate-spin text-primary" /> Running {r.completed}/{r.total}
                    </span>
                  ) : r.status === "cancelled" ? (
                    <span className="text-xs text-muted-foreground">
                      Cancelled {r.completed}/{r.total}
                    </span>
                  ) : (
                    <span className="flex items-center gap-2 text-xs text-destructive">
                      <TriangleAlert className="size-3.5" /> Failed
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  <time dateTime={r.at} suppressHydrationWarning>
                    {new Date(r.at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                  </time>
                  <span className="block text-xs text-muted-foreground" suppressHydrationWarning>
                    {new Date(r.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </td>
                <td className="px-3 py-3">
                  <span className="flex gap-1.5">
                    {r.modules.map((m) => {
                      const chip = MODULE_CHIP[m]
                      if (!chip) return null
                      const Icon = chip.icon
                      return (
                        <Tooltip key={m}>
                          <TooltipTrigger asChild>
                            <span className={cn("grid size-7 place-items-center rounded-full border border-border bg-raised", chip.className)} aria-label={chip.label}>
                              <Icon className="size-3.5" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>{chip.label}</TooltipContent>
                        </Tooltip>
                      )
                    })}
                    {r.modules.length === 0 && <span className="text-xs text-muted-foreground">—</span>}
                  </span>
                </td>
                <td className="py-3 pr-5 pl-3">
                  <span className="flex justify-end gap-1.5">
                    <Button asChild variant="outline" size="icon-sm" className="rounded-lg bg-raised" aria-label={`Open scan ${r.id}`}>
                      <Link href={`/run?run=${r.id}`}>
                        <Eye />
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      className="rounded-lg bg-raised"
                      onClick={() => rerun(r)}
                      disabled={!r.targetExists || r.status === "running" || rerunning !== null}
                      aria-label={`Rerun scan ${r.id} with the same tests`}
                    >
                      {rerunning === r.id ? <LoaderCircle className="animate-spin" /> : <RotateCcw />}
                    </Button>
                  </span>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center" data-testid="runs-empty">
          <p className="font-medium">No scans yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">Run the quick demo to attack a sample app. Every scan you run shows up here with its score.</p>
          {quickStart}
        </div>
      )}
      {rows.length > 0 && shown.length === 0 && <p className="px-6 py-10 text-center text-sm text-muted-foreground">No scans match this search or filter.</p>}
    </section>
  )
}
