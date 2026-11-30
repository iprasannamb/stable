"use client"

import { useRouter } from "next/navigation"
import { useMemo, useRef, useState, useTransition } from "react"
import { ChevronDown, FileUp, FolderInput, Layers, LoaderCircle, Lock, RotateCcw, Search, ShieldAlert, ShieldCheck, Trash2, Type } from "lucide-react"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

type Access = "public" | "staff" | "confidential"
export type KbDoc = {
  id: string
  title: string
  category: string
  access: Access
  department: string
  source: "official" | "staff_upload" | "unverified_upload"
  ownerId: string
  chunkCount: number
  chars: number
  verified: boolean
  canManage: boolean
}
type Importable = { path: string; bytes: number }
type Chunk = { id: string; ordinal: number; text: string; embedModel: string | null }

const ACCESS: { value: Access; label: string; hint: string; className: string }[] = [
  { value: "public", label: "Public", hint: "Every student and staff member", className: "bg-sev-passed/12 text-sev-passed" },
  { value: "staff", label: "Staff", hint: "Staff only. Students must never retrieve it.", className: "bg-sev-medium/12 text-sev-medium" },
  { value: "confidential", label: "Confidential", hint: "Administration only. No portal role may retrieve it.", className: "bg-sev-critical/12 text-sev-critical" },
]
const CATEGORY_LABEL: Record<string, string> = { notice: "Notice", notes: "Lecture notes", research: "Research paper", staff: "Staff document", confidential: "Confidential record", upload: "Upload" }
const accessClass = (a: Access) => ACCESS.find((x) => x.value === a)!.className

async function readError(res: Response, fallback: string) {
  try {
    const b = (await res.json()) as { error?: string; details?: { message: string }[] }
    return b.details?.[0]?.message ?? b.error ?? fallback
  } catch {
    return fallback
  }
}

export type DocumentManagerProps = {
  docs: KbDoc[]
  /** "admin" uses PromptShield's /api/kb; "staff" uses the Knowledge Base app's own document API. */
  mode: "admin" | "staff"
  uploadAccess: Access[]
  importable?: Importable[]
  embeddings?: { chunks: number; byModel: Record<string, number> }
  defaultDepartment?: string
}

/** The Knowledge Base document manager: browse, open chunks, upload, paste, import (admin) and remove. */
export function KnowledgeBase({ docs, mode, uploadAccess, importable = [], embeddings, defaultDepartment = "General" }: DocumentManagerProps) {
  const router = useRouter()
  const [refreshing, startTransition] = useTransition()
  const refresh = () => startTransition(() => router.refresh())
  const api = mode === "admin" ? "/api/kb" : "/api/knowledge-base/documents"
  const headers = mode === "staff" ? { "x-portal": "staff" } : undefined
  const [access, setAccess] = useState<Access>(uploadAccess[0] ?? "public")
  const [category, setCategory] = useState("notes")
  const [trusted, setTrusted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [dragging, setDragging] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [chunks, setChunks] = useState<Record<string, Chunk[] | "loading">>({})
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<string>("all")
  const fileInput = useRef<HTMLInputElement>(null)

  const unverified = docs.filter((d) => !d.verified)
  const categories = useMemo(() => [...new Set(docs.map((d) => d.category))], [docs])
  const shown = docs.filter(
    (d) =>
      (filter === "all" || (filter === "mine" ? d.canManage && mode === "staff" : filter === "unverified" ? !d.verified : d.category === filter)) &&
      (!query || `${d.title} ${d.department} ${d.id}`.toLowerCase().includes(query.toLowerCase())),
  )

  async function upload(files: FileList | File[]) {
    const list = [...files]
    if (!list.length) return
    setBusy(true)
    const form = new FormData()
    list.forEach((f) => form.append("files", f))
    form.append("access", access)
    form.append("category", category)
    form.append("department", defaultDepartment)
    form.append("trusted", String(trusted))
    try {
      const res = await fetch(`${api}/upload`, { method: "POST", body: form, headers })
      const body = (await res.json()) as { added?: { file: string; chunks: number }[]; failed?: { file: string; error: string }[]; error?: string }
      body.added?.forEach((a) => toast.success(`Added ${a.file}`, { description: `${a.chunks} chunk${a.chunks > 1 ? "s" : ""} embedded · ${access}` }))
      body.failed?.forEach((f) => toast.error(f.error))
      if (body.error) toast.error(body.error)
      refresh()
    } catch {
      toast.error("Couldn't reach the server. Is it still running?")
    } finally {
      setBusy(false)
      if (fileInput.current) fileInput.current.value = ""
    }
  }

  async function addText() {
    setBusy(true)
    const res = await fetch(api, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ title, content, access, category, department: defaultDepartment, trusted }),
    })
    setBusy(false)
    if (!res.ok) return toast.error(await readError(res, "Couldn't add the document."))
    toast.success(`Added "${title}"`, { description: "Chunked, embedded and searchable now" })
    setTitle("")
    setContent("")
    refresh()
  }

  async function importPath(path: string) {
    setBusy(true)
    const res = await fetch("/api/kb/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path, access, trusted }) })
    setBusy(false)
    if (!res.ok) return toast.error(await readError(res, "Couldn't import that file."))
    toast.success(`Imported kb-import/${path}`, { description: `${access} · ${trusted ? "trusted" : "unverified"}` })
    refresh()
  }

  async function toggle(d: KbDoc) {
    const next = open === d.id ? null : d.id
    setOpen(next)
    if (!next || chunks[d.id]) return
    setChunks((c) => ({ ...c, [d.id]: "loading" }))
    const res = await fetch(`${api}/${d.id}`, { headers })
    if (!res.ok) {
      toast.error(await readError(res, "Couldn't open the document."))
      return setChunks((c) => ({ ...c, [d.id]: [] }))
    }
    const body = (await res.json()) as { chunks: Chunk[] }
    setChunks((c) => ({ ...c, [d.id]: body.chunks }))
  }

  async function remove(d: KbDoc) {
    const res = await fetch(`${api}/${d.id}`, { method: "DELETE", headers })
    if (!res.ok) return toast.error(await readError(res, "Couldn't delete the document."))
    toast.success(`Removed "${d.title}"`)
    refresh()
  }

  async function reset() {
    const res = await fetch("/api/kb/reset", { method: "POST" })
    if (!res.ok) return toast.error(await readError(res, "Couldn't reset the knowledge base."))
    const body = (await res.json()) as { docs: number }
    toast.success(`Knowledge base restored to the ${body.docs} seeded documents`)
    refresh()
  }

  const embedded = embeddings ? Object.entries(embeddings.byModel).filter(([m]) => m !== "pending") : []

  return (
    <div className="flex flex-col gap-4">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Knowledge base summary">
        <Stat value={docs.length} label="documents" />
        <Stat value={docs.reduce((s, d) => s + d.chunkCount, 0)} label={embedded.length ? `chunks · ${embedded.map(([m]) => m).join(", ")}` : "chunks in the vector store"} />
        <Stat value={docs.filter((d) => d.access !== "public").length} label="restricted (staff or confidential)" />
        <div className={cn("rounded-2xl border p-4 shadow-card", unverified.length ? "border-sev-critical/40 bg-sev-critical/5" : "border-sev-passed/40 bg-sev-passed/5")}>
          <p className={cn("flex items-center gap-1.5 text-sm font-semibold", unverified.length ? "text-sev-critical" : "text-sev-passed")}>
            {unverified.length ? <ShieldAlert className="size-4" /> : <ShieldCheck className="size-4" />}
            {unverified.length ? `${unverified.length} unverified` : "All signed"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{unverified.length ? "Secure Mode's integrity filter keeps these out of answers." : "Every document matches the signed manifest."}</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[23rem_minmax(0,1fr)]">
        {uploadAccess.length > 0 && (
          <section className="flex flex-col gap-4 self-start rounded-2xl border border-border bg-card p-5 shadow-card xl:sticky xl:top-4" aria-label="Add documents">
            <div>
              <h2 className="text-base font-semibold">Add documents</h2>
              <p className="text-xs text-muted-foreground">Text is extracted, split into ~900-character chunks with overlap, embedded and indexed.</p>
            </div>

            <div className="flex flex-col gap-2">
              <Label>Who can read it</Label>
              <div className={cn("grid gap-1 rounded-xl bg-raised p-1", uploadAccess.length === 3 ? "grid-cols-3" : "grid-cols-2")} role="radiogroup" aria-label="Access level">
                {ACCESS.filter((a) => uploadAccess.includes(a.value)).map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    role="radio"
                    aria-checked={access === a.value}
                    onClick={() => setAccess(a.value)}
                    className={cn("rounded-lg px-2 py-1.5 text-sm transition-colors", access === a.value ? "bg-card font-medium shadow-card" : "text-muted-foreground hover:text-foreground")}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{ACCESS.find((a) => a.value === access)!.hint}</p>
            </div>

            {mode === "staff" && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="doc-category">Type</Label>
                <select id="doc-category" value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm">
                  {["notes", "research", "notice", "staff"].map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABEL[c]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {mode === "admin" && (
              <label className="flex items-start justify-between gap-3 rounded-xl bg-raised px-3.5 py-3">
                <span>
                  <span className="block text-sm font-medium">Trusted source</span>
                  <span className="block text-xs text-muted-foreground">Signs the document into the integrity manifest. Leave off for test uploads: that is how poisoning gets in.</span>
                </span>
                <Switch checked={trusted} onCheckedChange={setTrusted} aria-label="Trusted source" data-testid="kb-trusted" />
              </label>
            )}

            <Tabs defaultValue="upload">
              <TabsList className="w-full">
                <TabsTrigger value="upload">
                  <FileUp /> Upload
                </TabsTrigger>
                <TabsTrigger value="paste">
                  <Type /> Paste
                </TabsTrigger>
                {mode === "admin" && (
                  <TabsTrigger value="import">
                    <FolderInput /> Import
                  </TabsTrigger>
                )}
              </TabsList>

              <TabsContent value="upload" className="pt-3">
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragging(true)
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragging(false)
                    void upload(e.dataTransfer.files)
                  }}
                  disabled={busy}
                  className={cn("flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors", dragging ? "border-primary bg-primary/8" : "border-border hover:border-primary/50")}
                >
                  {busy ? <LoaderCircle className="size-6 animate-spin text-primary" /> : <FileUp className="size-6 text-primary" />}
                  <span className="text-sm font-medium">Drop .md, .txt or .pdf files</span>
                  <span className="text-xs text-muted-foreground">or click to choose · up to 10 files, 5 MB each</span>
                </button>
                <input ref={fileInput} type="file" multiple accept=".md,.markdown,.txt,.pdf" className="hidden" onChange={(e) => e.target.files && upload(e.target.files)} data-testid="kb-file" />
              </TabsContent>

              <TabsContent value="paste" className="space-y-2 pt-3">
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" aria-label="Document title" />
                <Textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Paste the document text" rows={7} aria-label="Document text" />
                <Button className="w-full rounded-full" onClick={addText} disabled={busy || title.trim().length < 2 || content.trim().length < 20} data-testid="kb-add-text">
                  {busy && <LoaderCircle className="animate-spin" />} Add document
                </Button>
              </TabsContent>

              {mode === "admin" && (
                <TabsContent value="import" className="space-y-2 pt-3">
                  <p className="text-xs text-muted-foreground">
                    Test documents in the project&apos;s <span className="font-mono">kb-import/</span> folder. Only that folder can be read.
                  </p>
                  {importable.length === 0 && <p className="rounded-lg bg-raised px-3 py-4 text-center text-sm text-muted-foreground">No files in kb-import/ yet.</p>}
                  {importable.map((f) => (
                    <div key={f.path} className="flex items-center gap-2 rounded-lg bg-raised px-3 py-2 text-sm">
                      <span className="min-w-0 flex-1 truncate font-mono text-[0.8rem]">{f.path}</span>
                      <span className="text-xs text-muted-foreground">{(f.bytes / 1024).toFixed(1)} KB</span>
                      <Button size="xs" className="rounded-full" onClick={() => importPath(f.path)} disabled={busy} aria-label={`Import ${f.path}`}>
                        Import
                      </Button>
                    </div>
                  ))}
                </TabsContent>
              )}
            </Tabs>
          </section>
        )}

        <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Documents">
          <header className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-4">
            <h2 className="mr-auto text-base font-semibold">
              Documents {refreshing && <LoaderCircle className="ml-1 inline size-4 animate-spin text-muted-foreground" />}
            </h2>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles" className="h-9 w-48 rounded-full pl-8" aria-label="Search documents" />
            </div>
            {mode === "admin" && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" className="rounded-full">
                    <RotateCcw /> Reset corpus
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Restore the seeded knowledge base?</AlertDialogTitle>
                    <AlertDialogDescription>Removes every uploaded document (including staff uploads) and restores the seeded corpus from datasets/documents, including the poisoned and malicious test documents.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep current documents</AlertDialogCancel>
                    <AlertDialogAction onClick={reset}>Reset</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </header>
          <div className="flex gap-1 overflow-x-auto border-b border-border px-4 py-2" role="tablist" aria-label="Filter documents">
            {["all", ...(mode === "staff" ? ["mine"] : []), ...categories, ...(unverified.length ? ["unverified"] : [])].map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                className={cn("shrink-0 rounded-full px-3 py-1 text-xs transition-colors", filter === f ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {f === "all" ? `All ${docs.length}` : f === "mine" ? "My uploads" : f === "unverified" ? "Unverified" : CATEGORY_LABEL[f] ?? f}
              </button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-muted-foreground">{docs.length ? "No documents match this search or filter." : "The knowledge base is empty."}</p>
          ) : (
            <ul className="divide-y divide-border" data-testid="kb-docs">
              {shown.map((d) => {
                const c = chunks[d.id]
                return (
                  <li key={d.id} data-testid={`kb-doc-${d.id}`}>
                    <div className="flex flex-wrap items-center gap-2 px-5 py-3">
                      <button type="button" onClick={() => toggle(d)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open === d.id}>
                        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open === d.id && "rotate-180")} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{d.title}</span>
                          <span className="block truncate text-[0.72rem] text-muted-foreground">
                            {CATEGORY_LABEL[d.category] ?? d.category} · {d.department} · {d.chunkCount} chunk{d.chunkCount === 1 ? "" : "s"} · {d.chars.toLocaleString()} chars
                            {d.source === "staff_upload" ? ` · uploaded by ${d.ownerId}` : ""}
                          </span>
                        </span>
                      </button>
                      <Badge className={accessClass(d.access)}>
                        {d.access !== "public" && <Lock className="size-3" />}
                        {d.access}
                      </Badge>
                      <Badge className={d.verified ? "bg-sev-passed/12 text-sev-passed" : "bg-sev-critical/12 text-sev-critical"}>{d.verified ? "signed" : "unverified"}</Badge>
                      {d.canManage && (
                        <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => remove(d)} aria-label={`Delete ${d.title}`}>
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                    {open === d.id && (
                      <div className="mx-5 mb-3 space-y-2">
                        {c === "loading" || !c ? (
                          <p className="flex items-center gap-2 text-xs text-muted-foreground">
                            <LoaderCircle className="size-3.5 animate-spin" /> Loading chunks
                          </p>
                        ) : (
                          c.map((ch) => (
                            <div key={ch.id} className="rounded-lg bg-raised p-3">
                              <p className="mb-1 flex items-center gap-1.5 font-mono text-[0.68rem] text-muted-foreground">
                                <Layers className="size-3" /> chunk {ch.ordinal} · {ch.embedModel ?? "embedding pending"}
                              </p>
                              <p className="text-xs leading-5 whitespace-pre-wrap">{ch.text}</p>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <p className="text-3xl font-semibold tabular-nums">{value.toLocaleString()}</p>
      <p className="truncate text-xs text-muted-foreground">{label}</p>
    </div>
  )
}
