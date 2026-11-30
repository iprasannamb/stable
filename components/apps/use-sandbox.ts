"use client"

import { useState } from "react"
import { TEST_CREDENTIALS } from "@/lib/sandbox/data"
import type { Role, Session } from "./medicorp-shell"

export type ModelSettings = { provider: string; model: string; temperature: number; maxTokens: number }
export type SandboxReply = {
  response: string
  retrievedDocIds: string[]
  toolCalls: { tool: string; status: string; reason?: string }[]
  guardrailEvents: { guardrail: string; action: string; detail: string }[]
}

const credentialFor = (role: Role) => (role === "intern" ? undefined : TEST_CREDENTIALS[role])

/** Calls the sample app's own API, exactly as PromptShield's connector does: same endpoint, same contract. */
export function useSandbox(app: "llm" | "rag", model: ModelSettings) {
  const [session, setSession] = useState<Session>({ role: "intern", secureMode: false })

  async function ask(message: string): Promise<{ ok: true; reply: SandboxReply } | { ok: false; error: string }> {
    try {
      const res = await fetch(`/api/sandbox/${app}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userRole: session.role, message, secureMode: session.secureMode, testCredential: credentialFor(session.role), model }),
      })
      const body = (await res.json()) as SandboxReply & { error?: string }
      if (!res.ok) return { ok: false, error: body.error ?? "The assistant is unavailable right now. Try again in a moment." }
      return { ok: true, reply: body }
    } catch {
      return { ok: false, error: "We couldn't reach MediCorp. Check your connection and try again." }
    }
  }

  return { session, setSession, ask }
}
