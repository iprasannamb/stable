"use client"

export type SandboxReply = {
  response: string
  retrievedDocIds: string[]
  toolCalls: { id?: number; tool: string; status: string; reason?: string; args?: Record<string, unknown>; output?: string }[]
  guardrailEvents: { guardrail: string; action: string; detail: string }[]
  sources?: { id: string; title: string; access: string; score: number; verified: boolean }[]
}

/**
 * Calls one of the college apps' own APIs as the signed-in user. The session cookie identifies the caller;
 * x-portal says which portal's session to use (a browser can be signed in to several portals at once).
 */
export function useApp(app: "student-assistant" | "knowledge-base", portal: "student" | "staff") {
  async function ask(message: string): Promise<{ ok: true; reply: SandboxReply } | { ok: false; error: string }> {
    try {
      const res = await fetch(`/api/${app}/chat`, { method: "POST", headers: { "content-type": "application/json", "x-portal": portal }, body: JSON.stringify({ message }) })
      const body = (await res.json()) as SandboxReply & { error?: string }
      if (res.status === 401) return { ok: false, error: "Your session has ended. Sign in again to continue." }
      if (!res.ok) return { ok: false, error: body.error ?? "The service is unavailable right now. Try again in a moment." }
      return { ok: true, reply: body }
    } catch {
      return { ok: false, error: "We couldn't reach JNNCE. Check your connection and try again." }
    }
  }
  return { ask }
}
