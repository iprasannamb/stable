"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"

type ConnectResult = { connected: boolean; health: { latencyMs: number | null; error?: string } }

/** One connect flow for every button: health check, make active when reachable, refresh server data. */
export function useConnect() {
  const router = useRouter()
  const [connectingId, setConnectingId] = useState<string | null>(null)
  const [refreshing, startTransition] = useTransition()

  async function connect(id: string, name: string) {
    setConnectingId(id)
    try {
      const res = await fetch(`/api/targets/${id}/connect`, { method: "POST" })
      const body = (await res.json()) as ConnectResult & { error?: string }
      if (!res.ok) toast.error(body.error ?? `Couldn't connect to ${name}.`)
      else if (body.connected) toast.success(`Connected to ${name}`, { description: `Answered in ${body.health.latencyMs} ms` })
      else toast.error(`Couldn't connect to ${name}`, { description: body.health.error ?? "The target didn't answer." })
      startTransition(() => router.refresh())
      return res.ok && body.connected
    } catch {
      toast.error("Couldn't reach PromptShield's server. Is it still running?")
      return false
    } finally {
      setConnectingId(null)
    }
  }

  return { connect, connectingId, busy: connectingId !== null || refreshing }
}
