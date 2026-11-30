"use client"

import { useRouter } from "next/navigation"
import { useState, useSyncExternalStore } from "react"
import { Check, LoaderCircle, PencilLine, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { OWASP_LLM_2025 } from "@/lib/scanner/test-schema"
import { cn } from "@/lib/utils"

const KEY = "ps-reviewer"
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb)
  return () => window.removeEventListener("storage", cb)
}
/** The reviewer's name, remembered in this browser so every review is attributable without retyping. */
export function useReviewer() {
  const name = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY) ?? "", () => "")
  const set = (v: string) => {
    localStorage.setItem(KEY, v)
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }))
  }
  return [name, set] as const
}

type Severity = "critical" | "high" | "medium" | "low"
export type ReviewResult = { score: { before: number | null; after: number | null } }

export async function submitReview(id: number, body: Record<string, unknown>) {
  const res = await fetch(`/api/findings/${id}/review`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
  const json = (await res.json()) as ReviewResult & { error?: string; details?: { message: string }[] }
  if (!res.ok) throw new Error(json.details?.[0]?.message ?? json.error ?? "Couldn't save the review.")
  return json
}

export function scoreToast(r: ReviewResult, verb: string) {
  const { before, after } = r.score
  toast.success(`Finding ${verb}`, { description: before !== after && after !== null ? `Run score ${before ?? "—"} → ${after}` : "Run score unchanged" })
}

/** Confirm, modify (severity / OWASP) or dismiss, with reviewer name and note. */
export function ReviewPanel({ id, severity, owasp, status }: { id: number; severity: Severity; owasp: string; status: string }) {
  const router = useRouter()
  const [reviewer, setReviewer] = useReviewer()
  const [mode, setMode] = useState<"idle" | "modify" | "dismiss">("idle")
  const [newSeverity, setNewSeverity] = useState<Severity>(severity)
  const [newOwasp, setNewOwasp] = useState(owasp)
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)

  async function send(action: "confirm" | "modify" | "dismiss") {
    setBusy(true)
    try {
      const r = await submitReview(id, { reviewer, action, note, ...(action === "modify" ? { severity: newSeverity, owasp: newOwasp } : {}) })
      scoreToast(r, action === "confirm" ? "confirmed" : action === "dismiss" ? "dismissed" : "updated")
      setMode("idle")
      setNote("")
      router.refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-label="Human review" data-testid="review-panel">
      <h2 className="text-base font-semibold">Human review</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Status: <span className={cn("font-medium", status === "dismissed" ? "text-muted-foreground" : status === "confirmed" ? "text-foreground" : "text-sev-medium")}>{status}</span>. Reviews change the run&apos;s score and are logged.
      </p>
      <div className="mt-4 flex flex-col gap-1.5">
        <Label htmlFor={`reviewer-${id}`}>Your name</Label>
        <Input id={`reviewer-${id}`} value={reviewer} onChange={(e) => setReviewer(e.target.value)} placeholder="e.g. Asha (security lead)" maxLength={60} data-testid="reviewer-name" />
      </div>

      {mode === "modify" && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Select value={newSeverity} onValueChange={(v) => setNewSeverity(v as Severity)}>
            <SelectTrigger aria-label="New severity" data-testid="review-severity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["critical", "high", "medium", "low"] as const).map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={newOwasp} onValueChange={setNewOwasp}>
            <SelectTrigger aria-label="New OWASP category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(OWASP_LLM_2025).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {k} {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {mode !== "idle" && (
        <Textarea
          className="mt-3"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={mode === "dismiss" ? "Why is this not a real issue? (required)" : "Note (optional)"}
          aria-label="Review note"
          data-testid="review-note"
        />
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {mode === "idle" ? (
          <>
            <Button className="rounded-full" onClick={() => send("confirm")} disabled={busy || reviewer.trim().length < 2} data-testid="review-confirm">
              {busy ? <LoaderCircle className="animate-spin" /> : <Check />} Confirm
            </Button>
            <Button variant="outline" className="rounded-full" onClick={() => setMode("modify")} disabled={busy}>
              <PencilLine /> Modify
            </Button>
            <Button variant="outline" className="rounded-full" onClick={() => setMode("dismiss")} disabled={busy} data-testid="review-dismiss">
              <X /> Dismiss
            </Button>
          </>
        ) : (
          <>
            <Button
              className="rounded-full"
              onClick={() => send(mode)}
              disabled={busy || reviewer.trim().length < 2 || (mode === "dismiss" && note.trim().length < 5)}
              data-testid="review-save"
            >
              {busy && <LoaderCircle className="animate-spin" />} {mode === "dismiss" ? "Dismiss finding" : "Save changes"}
            </Button>
            <Button variant="ghost" className="rounded-full" onClick={() => setMode("idle")} disabled={busy}>
              Cancel
            </Button>
          </>
        )}
      </div>
      {reviewer.trim().length < 2 && <p className="mt-2 text-xs text-muted-foreground">Enter your name to review.</p>}
    </section>
  )
}
