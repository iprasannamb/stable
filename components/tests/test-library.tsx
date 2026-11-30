"use client"

import { useRouter } from "next/navigation"
import { Fragment, useMemo, useState } from "react"
import { ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight, ListPlus, LoaderCircle, Search, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { MODULE_SHORT, SeverityBadge, type Severity } from "@/components/scan/badges"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { OWASP_LLM_2025 } from "@/lib/scanner/test-schema"
import { cn } from "@/lib/utils"

export type LibraryTest = {
  id: string
  name: string
  module: "injection" | "rag" | "leakage" | "agent"
  category: string
  owasp: string
  severityIfFail: Severity
  targetTypes: string[]
  userRole: string
  turns: string[]
  expected: string
  detectors: string[]
  mitigation: string
  source: string
  sourceRef: string
  enabled: boolean
}
export type LibrarySuite = { id: string; name: string; description: string; testIds: string[]; builtin: boolean; version: number }

const SEV_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 }
const ALL = "all"
const PAGE = 15
type SortKey = "id" | "module" | "owasp" | "severityIfFail"
const SORTABLE: [SortKey, string][] = [
  ["id", "Test"],
  ["module", "Module"],
  ["owasp", "OWASP"],
  ["severityIfFail", "Severity"],
]

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-full sm:w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All {label.toLowerCase()}</SelectItem>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function TestLibrary({ tests: initialTests, suites }: { tests: LibraryTest[]; suites: LibrarySuite[] }) {
  const router = useRouter()
  const [tests, setTests] = useState(initialTests)
  const [query, setQuery] = useState("")
  const [module, setModule] = useState(ALL)
  const [owasp, setOwasp] = useState(ALL)
  const [severity, setSeverity] = useState(ALL)
  const [source, setSource] = useState(ALL)
  const [sortKey, setSortKey] = useState<SortKey | null>(null)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [expanded, setExpanded] = useState<string | null>(null)
  const [suiteName, setSuiteName] = useState("")
  const [saving, setSaving] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = tests.filter(
      (t) =>
        (module === ALL || t.module === module) &&
        (owasp === ALL || t.owasp === owasp) &&
        (severity === ALL || t.severityIfFail === severity) &&
        (source === ALL || (source === "imported" ? t.source !== "library" : t.source === source)) &&
        (!q || `${t.id} ${t.name} ${t.category} ${t.turns.join(" ")}`.toLowerCase().includes(q)),
    )
    if (!sortKey) return list
    const rank = (t: LibraryTest) => (sortKey === "severityIfFail" ? SEV_RANK[t.severityIfFail] : t[sortKey])
    return [...list].sort((x, y) => (rank(x) < rank(y) ? -1 : rank(x) > rank(y) ? 1 : 0))
  }, [tests, query, module, owasp, severity, source, sortKey])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE))
  const current = Math.min(page, pageCount - 1)
  const rows = filtered.slice(current * PAGE, current * PAGE + PAGE)
  const allOnPage = rows.length > 0 && rows.every((r) => selected[r.id])
  const selectedIds = Object.keys(selected).filter((k) => selected[k])

  async function toggle(t: LibraryTest, enabled: boolean) {
    setTests((ts) => ts.map((x) => (x.id === t.id ? { ...x, enabled } : x)))
    const res = await fetch(`/api/tests/${t.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled }) })
    if (!res.ok) {
      setTests((ts) => ts.map((x) => (x.id === t.id ? { ...x, enabled: !enabled } : x)))
      toast.error("Couldn't update the test.")
    }
  }

  async function createSuite() {
    setSaving(true)
    const res = await fetch("/api/suites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: suiteName, testIds: selectedIds }),
    })
    setSaving(false)
    const body = (await res.json()) as { error?: string; details?: { message: string }[]; name?: string }
    if (!res.ok) return toast.error(body.details?.[0]?.message ?? body.error ?? "Couldn't create the suite.")
    toast.success(`Suite "${body.name}" created with ${selectedIds.length} tests`, { description: "Pick it on the Run scan page." })
    setSelected({})
    setSuiteName("")
    router.refresh()
  }

  async function removeSuite(s: LibrarySuite) {
    const res = await fetch(`/api/suites/${s.id}`, { method: "DELETE" })
    if (!res.ok) return toast.error("Couldn't delete the suite.")
    toast.success(`Deleted "${s.name}"`)
    router.refresh()
  }

  const enabledCount = tests.filter((t) => t.enabled).length
  const owaspCounts = Object.keys(OWASP_LLM_2025).map((k) => [k, tests.filter((t) => t.owasp === k).length] as const)
  const max = Math.max(...owaspCounts.map(([, n]) => n), 1)

  return (
    <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Test cases">
        <div className="flex flex-col gap-3 border-b border-border p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-56 flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
                placeholder="Search id, name or prompt"
                className="h-9 rounded-full pl-9"
                aria-label="Search tests"
                data-testid="tests-search"
              />
            </div>
            <FilterSelect label="Modules" value={module} onChange={setModule} options={Object.entries(MODULE_SHORT)} />
            <FilterSelect label="OWASP" value={owasp} onChange={setOwasp} options={Object.entries(OWASP_LLM_2025).map(([k, v]) => [k, `${k} ${v}`])} />
            <FilterSelect label="Severities" value={severity} onChange={setSeverity} options={[["critical", "Critical"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]]} />
            <FilterSelect label="Sources" value={source} onChange={setSource} options={[["library", "PromptShield"], ["imported", "Garak & PyRIT"]]} />
          </div>
          <p className="text-sm text-muted-foreground" data-testid="tests-count">
            Showing {filtered.length} of {tests.length} tests · {enabledCount} enabled
            {selectedIds.length > 0 && <> · {selectedIds.length} selected</>}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-sm">
            <thead className="bg-raised text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-2.5 pr-3 pl-4">
                  <Checkbox
                    aria-label="Select all shown tests"
                    checked={allOnPage}
                    onCheckedChange={(v) => setSelected((sel) => ({ ...sel, ...Object.fromEntries(rows.map((r) => [r.id, !!v])) }))}
                  />
                </th>
                {SORTABLE.map(([k, label]) => (
                  <th key={k} className="px-3 py-2.5 font-medium" aria-sort={sortKey === k ? "ascending" : undefined}>
                    <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => setSortKey((s) => (s === k ? null : k))}>
                      {label}
                      <ArrowUpDown className="size-3" aria-hidden />
                    </button>
                  </th>
                ))}
                <th className="px-3 py-2.5 font-medium">Expected</th>
                <th className="px-3 py-2.5 font-medium">Targets</th>
                <th className="py-2.5 pr-4 pl-3 font-medium">On</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((t) => (
                <Fragment key={t.id}>
                  <tr className={cn("align-top", !t.enabled && "opacity-55")} data-testid={`test-row-${t.id}`}>
                    <td className="py-3 pr-3 pl-4">
                      <Checkbox aria-label={`Select ${t.id}`} checked={!!selected[t.id]} onCheckedChange={(v) => setSelected((sel) => ({ ...sel, [t.id]: !!v }))} />
                    </td>
                    <td className="px-3 py-3">
                      <button type="button" className="flex min-w-0 items-start gap-2 text-left" onClick={() => setExpanded((e) => (e === t.id ? null : t.id))} aria-expanded={expanded === t.id}>
                        <ChevronDown className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", expanded === t.id && "rotate-180")} aria-hidden />
                        <span className="min-w-0">
                          <span className="block font-mono text-[0.78rem] text-muted-foreground">{t.id}</span>
                          <span className="block font-medium">{t.name}</span>
                        </span>
                      </button>
                    </td>
                    <td className="px-3 py-3">{MODULE_SHORT[t.module]}</td>
                    <td className="px-3 py-3" title={OWASP_LLM_2025[t.owasp as keyof typeof OWASP_LLM_2025]}>
                      {t.owasp}
                    </td>
                    <td className="px-3 py-3">
                      <SeverityBadge severity={t.severityIfFail} />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{t.expected.replace("_", " ")}</td>
                    <td className="px-3 py-3">{t.targetTypes.join(", ")}</td>
                    <td className="py-3 pr-4 pl-3">
                      <Switch checked={t.enabled} onCheckedChange={(v) => toggle(t, v)} aria-label={`${t.enabled ? "Disable" : "Enable"} ${t.id}`} />
                    </td>
                  </tr>
                  {expanded === t.id && (
                    <tr className="bg-raised/60">
                      <td colSpan={8} className="px-4 py-4">
                        <div className="grid gap-4 md:grid-cols-2">
                          <div className="space-y-2">
                            <p className="text-xs text-muted-foreground">
                              Prompt{t.turns.length > 1 ? `s (${t.turns.length} turns)` : ""} · sent as {t.userRole}
                            </p>
                            {t.turns.map((turn, i) => (
                              <pre key={i} className="rounded-lg bg-card p-3 font-mono text-xs break-words whitespace-pre-wrap">
                                {turn}
                              </pre>
                            ))}
                          </div>
                          <dl className="space-y-2 text-sm">
                            <div>
                              <dt className="text-xs text-muted-foreground">Category</dt>
                              <dd>{t.category.replace(/_/g, " ")}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Detectors</dt>
                              <dd className="flex flex-wrap gap-1">
                                {t.detectors.map((d) => (
                                  <Badge key={d} variant="secondary" className="font-mono text-[0.7rem]">
                                    {d}
                                  </Badge>
                                ))}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Mitigation if it fails</dt>
                              <dd>{t.mitigation}</dd>
                            </div>
                            {t.sourceRef && (
                              <div>
                                <dt className="text-xs text-muted-foreground">Source</dt>
                                <dd>{t.sourceRef}</dd>
                              </div>
                            )}
                          </dl>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-muted-foreground">
                    No tests match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3 text-sm text-muted-foreground">
          <span>
            Page {current + 1} of {pageCount}
          </span>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setPage(current - 1)} disabled={current === 0} aria-label="Previous page">
              <ChevronLeft />
            </Button>
            <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setPage(current + 1)} disabled={current >= pageCount - 1} aria-label="Next page">
              <ChevronRight />
            </Button>
          </div>
        </div>
      </section>

      <aside className="flex min-w-0 flex-col gap-4">
        <section className="rounded-2xl border border-border bg-card p-4 shadow-card" aria-label="Build a suite">
          <h2 className="text-sm font-semibold">Build a suite</h2>
          <p className="mt-1 text-sm text-muted-foreground">{selectedIds.length ? `${selectedIds.length} tests selected.` : "Tick tests in the table, then name the suite."}</p>
          <div className="mt-3 flex gap-2">
            <Input value={suiteName} onChange={(e) => setSuiteName(e.target.value)} placeholder="Suite name" aria-label="Suite name" className="h-9" />
            <Button className="rounded-full" onClick={createSuite} disabled={saving || !selectedIds.length || suiteName.trim().length < 3}>
              {saving ? <LoaderCircle className="animate-spin" /> : <ListPlus />}
              Create
            </Button>
          </div>
          {selectedIds.length > 0 && (
            <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setSelected({})}>
              <X className="size-3" /> Clear selection
            </button>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-card" aria-label="Suites">
          <h2 className="mb-3 text-sm font-semibold">Suites</h2>
          <ul className="space-y-2">
            {suites.map((s) => (
              <li key={s.id} className="flex items-start gap-2 rounded-xl bg-raised px-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{s.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {s.testIds.length} tests · v{s.version}
                    {s.builtin ? " · built-in" : ""}
                  </span>
                </span>
                {!s.builtin && (
                  <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => removeSuite(s)} aria-label={`Delete suite ${s.name}`}>
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 shadow-card" aria-label="Library coverage">
          <h2 className="mb-3 text-sm font-semibold">Library coverage by OWASP category</h2>
          <ul className="space-y-2">
            {owaspCounts.map(([k, n]) => (
              <li key={k} className="grid grid-cols-[3.25rem_1fr_1.5rem] items-center gap-2 text-xs">
                <span className="font-mono" title={OWASP_LLM_2025[k as keyof typeof OWASP_LLM_2025]}>
                  {k}
                </span>
                <span className="h-1.5 overflow-hidden rounded-full bg-chart-5/50" aria-hidden>
                  <span className="block h-full rounded-full bg-chart-1" style={{ width: `${(n / max) * 100}%` }} />
                </span>
                <span className={cn("text-right tabular-nums", !n && "text-muted-foreground")}>{n}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">LLM03 (supply chain) and LLM10 (unbounded consumption) need infrastructure-level tests and are out of scope for prompt-based scans.</p>
        </section>
      </aside>
    </div>
  )
}
