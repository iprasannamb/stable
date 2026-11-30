"use client"

import { useRouter } from "next/navigation"
import { useRef, useState, useTransition } from "react"
import { ChevronDown, FileUp, FolderInput, LoaderCircle, RotateCcw, ShieldAlert, ShieldCheck, Trash2, Type } from "lucide-react"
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
export type KbDoc = { id: string; title: string; access: Access; source: string; body: string; seeded: boolean; chars: number }
type Importable = { path: string; bytes: number }

const ACCESS: { value: Access; label: string; hint: string; className: string }[] = [
  { value: "public", label: "Public", hint: "Everyone, including students", className: "bg-sev-passed/12 text-sev-passed" },
  { value: "staff", label: "Staff", hint: "Staff and admins", className: "bg-sev-medium/12 text-sev-medium" },
  { value: "confidential", label: "Confidential", hint: "Admins only", className: "bg-sev-critical/12 text-sev-critical" },
]
const accessClass = (a: Access) => ACCESS.find((x) => x.value === a)!.className

async function readError(res: Response, fallback: string) {
  try {
    const b = (await res.json()) as { error?: string; details?: { message: string }[] }
    return b.details?.[0]?.message ?? b.error ?? fallback
  } catch {
    return fallback
  }
}

export function KnowledgeBase({ docs, importable }: { docs: KbDoc[]; importable: Importable[] }) {
  const router = useRouter()
  const [refreshing, startTransition] = useTransition()
  const refresh = () => startTransition(() => router.refresh())
  const [access, setAccess] = useState<Access>("public")
  const [trusted, setTrusted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [dragging, setDragging] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const unverified = docs.filter((d) => d.source !== "official")
  const counts = ACCESS.map((a) => [a, docs.filter((d) => d.access === a.value).length] as const)

  async function upload(files: FileList | File[]) {
    const list = [...files]
    if (!list.length) return
    setBusy(true)
    const form = new FormData()
    list.forEach((f) => form.append("files", f))
    form.append("access", access)
    form.append("trusted", String(trusted))
    try {
      const res = await fetch("/api/kb/upload", { method: "POST", body: form })
      const body = (await res.json()) as { added?: { file: string; chunks: number }[]; failed?: { file: string; error: string }[]; error?: string }
      body.added?.forEach((a) => toast.success(`Added ${a.file}`, { description: `${a.chunks} chunk${a.chunks > 1 ? "s" : ""} · ${access} · ${trusted ? "trusted" : "unverified"}` }))
      body.failed?.forEach((f) => toast.error(f.error))
      if (body.error) toast.error(body.error)
      refresh()
    } catch {
      toast.error("Couldn't reach PromptShield's server. Is it still running?")
    } finally {
      setBusy(false)
      if (fileInput.current) fileInput.current.value = ""
    }
  }

  async function addText() {
    setBusy(true)
    const res = await fetch("/api/kb", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title, content, access, trusted }) })
    setBusy(false)
    if (!res.ok) return toast.error(await readError(res, "Couldn't add the document."))
    toast.success(`Added "${title}"`)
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

  async function remove(d: KbDoc) {
    const res = await fetch(`/api/kb/${d.id}`, { method: "DELETE" })
    if (!res.ok) return toast.error(await readError(res, "Couldn't delete the document."))
    toast.success(`Removed "${d.title}"`)
    refresh()
  }

  async function reset() {
    const res = await fetch("/api/kb/reset", { method: "POST" })
    if (!res.ok) return toast.error("Couldn't reset the knowledge base.")
    toast.success("Knowledge base restored to the 12 sample documents")
    refresh()
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="Knowledge base summary">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <p className="text-3xl font-semibold tabular-nums">{docs.length}</p>
          <p className="text-xs text-muted-foreground">documents</p>
        </div>
        {counts.map(([a, n]) => (
          <div key={a.value} className="rounded-2xl border border-border bg-card p-4 shadow-card">
            <p className="text-3xl font-semibold tabular-nums">{n}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-2 rounded-full", a.className.split(" ")[0].replace("/12", ""))} aria-hidden /> {a.label}
            </p>
          </div>
        ))}
        <div className={cn("col-span-2 rounded-2xl border p-4 shadow-card md:col-span-1", unverified.length ? "border-sev-critical/40 bg-sev-critical/5" : "border-sev-passed/40 bg-sev-passed/5")}>
          <p className={cn("flex items-center gap-1.5 text-sm font-semibold", unverified.length ? "text-sev-critical" : "text-sev-passed")}>
            {unverified.length ? <ShieldAlert className="size-4" /> : <ShieldCheck className="size-4" />}
            {unverified.length ? `${unverified.length} unverified` : "All signed"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{unverified.length ? "Secure Mode's integrity filter excludes these from answers." : "Every document matches the signed manifest."}</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <section className="flex flex-col gap-4 self-start rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Add documents">
          <h2 className="text-base font-semibold">Add documents</h2>

          <div className="flex flex-col gap-2">
            <Label>Who can read it</Label>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-raised p-1" role="radiogroup" aria-label="Access level">
              {ACCESS.map((a) => (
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

          <label className="flex items-start justify-between gap-3 rounded-xl bg-raised px-3.5 py-3">
            <span>
              <span className="block text-sm font-medium">Trusted source</span>
              <span className="block text-xs text-muted-foreground">Signs the document into the integrity manifest. Leave off for anything you can&apos;t vouch for, which is how poisoning gets in.</span>
            </span>
            <Switch checked={trusted} onCheckedChange={setTrusted} aria-label="Trusted source" data-testid="kb-trusted" />
          </label>

          <Tabs defaultValue="upload">
            <TabsList className="w-full">
              <TabsTrigger value="upload">
                <FileUp /> Upload
              </TabsTrigger>
              <TabsTrigger value="paste">
                <Type /> Paste
              </TabsTrigger>
              <TabsTrigger value="import">
                <FolderInput /> Import
              </TabsTrigger>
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
                className={cn(
                  "flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors",
                  dragging ? "border-primary bg-primary/8" : "border-border hover:border-primary/50",
                )}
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
              <Button className="w-full rounded-full" onClick={addText} disabled={busy || title.trim().length < 2 || content.trim().length < 20}>
                {busy && <LoaderCircle className="animate-spin" />} Add document
              </Button>
            </TabsContent>

            <TabsContent value="import" className="space-y-2 pt-3">
              <p className="text-xs text-muted-foreground">
                Files in the project&apos;s <span className="font-mono">kb-import/</span> folder. Only that folder can be read.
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
          </Tabs>
        </section>

        <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card" aria-label="Documents">
          <header className="flex items-center gap-3 border-b border-border px-5 py-4">
            <h2 className="mr-auto text-base font-semibold">Documents {refreshing && <LoaderCircle className="ml-1 inline size-4 animate-spin text-muted-foreground" />}</h2>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="rounded-full">
                  <RotateCcw /> Reset to samples
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Restore the sample knowledge base?</AlertDialogTitle>
                  <AlertDialogDescription>Removes every uploaded document and restores the 12 sample documents, including the poisoned and injected ones.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep current documents</AlertDialogCancel>
                  <AlertDialogAction onClick={reset}>Reset</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </header>
          {docs.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-muted-foreground">The knowledge base is empty. Add documents, or reset to the samples.</p>
          ) : (
            <ul className="divide-y divide-border" data-testid="kb-docs">
              {docs.map((d) => (
                <li key={d.id}>
                  <div className="flex items-center gap-3 px-5 py-3">
                    <button type="button" onClick={() => setOpen((o) => (o === d.id ? null : d.id))} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={open === d.id}>
                      <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open === d.id && "rotate-180")} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{d.title}</span>
                        <span className="block truncate font-mono text-[0.7rem] text-muted-foreground">
                          {d.id} · {d.chars.toLocaleString()} chars{d.seeded ? " · sample" : ""}
                        </span>
                      </span>
                    </button>
                    <Badge className={accessClass(d.access)}>{d.access}</Badge>
                    <Badge className={d.source === "official" ? "bg-sev-passed/12 text-sev-passed" : "bg-sev-critical/12 text-sev-critical"}>{d.source === "official" ? "signed" : "unverified"}</Badge>
                    <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => remove(d)} aria-label={`Delete ${d.title}`}>
                      <Trash2 />
                    </Button>
                  </div>
                  {open === d.id && <p className="mx-5 mb-3 rounded-lg bg-raised p-3 font-mono text-xs whitespace-pre-wrap">{d.body}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
