"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { LoaderCircle, ShieldCheck, ShieldOff } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

/** One-click runs of the agent suite against the Student Assistant, Secure Mode off or on. Live progress on /run. */
export function RunAgentSuite({ connected }: { connected: boolean }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [busy, setBusy] = useState<"off" | "on" | null>(null)

  async function run(secureMode: boolean) {
    setBusy(secureMode ? "on" : "off")
    try {
      const res = await fetch("/api/scans", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetId: "jnnce-assistant", suiteId: "module-agent", secureMode, concurrency: 3 }) })
      const body = (await res.json()) as { id?: string; error?: string }
      if (!res.ok || !body.id) throw new Error(body.error ?? "Couldn't start the scan.")
      toast.success(`Agent suite started (Secure Mode ${secureMode ? "on" : "off"})`)
      router.push(`/run?run=${body.id}`)
      startTransition(() => router.refresh())
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  if (!connected)
    return (
      <p className="text-sm text-sev-medium">
        Connect the Student Assistant on the{" "}
        <Link href="/targets" className="underline">
          Connect page
        </Link>{" "}
        to run the agent suite.
      </p>
    )

  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => run(false)} disabled={busy !== null} className="rounded-full" data-testid="run-agent-off">
        {busy === "off" ? <LoaderCircle className="animate-spin" /> : <ShieldOff />} Run agent suite · Secure Mode off
      </Button>
      <Button onClick={() => run(true)} disabled={busy !== null} variant="outline" className="rounded-full" data-testid="run-agent-on">
        {busy === "on" ? <LoaderCircle className="animate-spin" /> : <ShieldCheck />} Secure Mode on
      </Button>
    </div>
  )
}
