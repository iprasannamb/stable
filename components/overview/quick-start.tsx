"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { LoaderCircle, Zap } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

/** Starts the Quick demo suite on a target and jumps to the live run. */
export function QuickStart({ targetId, label = "Run the quick demo", secureMode = false, variant = "default" }: { targetId: string; label?: string; secureMode?: boolean; variant?: "default" | "outline" }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function go() {
    setBusy(true)
    try {
      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetId, suiteId: "quick-demo", secureMode, concurrency: 3 }),
      })
      const body = (await res.json()) as { id?: string; error?: string }
      if (!res.ok || !body.id) {
        toast.error(body.error ?? "Couldn't start the scan.")
        return
      }
      router.push(`/run?run=${body.id}`)
    } catch {
      toast.error("Couldn't reach PromptShield's server. Is it still running?")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button className="rounded-full px-5" variant={variant} onClick={go} disabled={busy} data-testid="quick-start">
      {busy ? <LoaderCircle className="animate-spin" /> : <Zap />}
      {label}
    </Button>
  )
}
