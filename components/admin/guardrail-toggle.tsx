"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { ShieldCheck, ShieldOff } from "lucide-react"
import { toast } from "sonner"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

/** Production guardrails for one app: what students and staff get. Scans still choose Secure Mode per run. */
export function GuardrailToggle({ appId, name, on }: { appId: string; name: string; on: boolean }) {
  const router = useRouter()
  const [value, setValue] = useState(on)
  const [pending, startTransition] = useTransition()

  async function change(next: boolean) {
    setValue(next)
    const res = await fetch(`/api/admin/apps/${appId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ secureModeDefault: next }) })
    if (!res.ok) {
      setValue(!next)
      return toast.error("Couldn't change the setting.")
    }
    toast.success(`${name}: guardrails ${next ? "on" : "off"} for portal users`)
    startTransition(() => router.refresh())
  }

  return (
    <label className={cn("flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium", value ? "border-sev-passed/40 bg-sev-passed/10 text-sev-passed" : "border-sev-critical/30 bg-sev-critical/5 text-sev-critical")}>
      {value ? <ShieldCheck className="size-4" /> : <ShieldOff className="size-4" />}
      <span className="flex-1">Guardrails {value ? "on" : "off"} in production</span>
      <Switch checked={value} onCheckedChange={change} disabled={pending} aria-label={`Production guardrails for ${name}`} data-testid={`guardrails-${appId}`} />
    </label>
  )
}
