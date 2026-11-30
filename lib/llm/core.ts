import { createHash } from "node:crypto"

export type LLMRequest = { system?: string; prompt: string }

export type LLMProvider = {
  name: string
  model: string
  generate(req: LLMRequest): Promise<string>
}

export type LLMCache = {
  get(key: string): { text: string; provider: string; model: string } | undefined
  set(key: string, value: { text: string; provider: string; model: string }): void
}

export type LLMResult = { text: string; provider: string; model: string; cached: boolean }

export class LLMUnavailableError extends Error {
  constructor(public readonly causes: { provider: string; error: string }[]) {
    super(
      causes.length
        ? `All LLM providers failed: ${causes.map((c) => `${c.provider} (${c.error})`).join("; ")}`
        : "No LLM provider configured. Add GROQ_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY to .env.",
    )
    this.name = "LLMUnavailableError"
  }
}

export const cacheKey = (req: LLMRequest) =>
  createHash("sha256")
    .update(JSON.stringify([req.system ?? "", req.prompt]))
    .digest("hex")

/**
 * Tries each provider in order and returns the first success. Responses are cached by prompt hash,
 * so reruns are reproducible and the demo keeps working when the network or a free tier is down.
 */
export function createLLM({ providers, cache }: { providers: LLMProvider[]; cache?: LLMCache }) {
  return {
    async generate(req: LLMRequest): Promise<LLMResult> {
      const key = cacheKey(req)
      const hit = cache?.get(key)
      if (hit) return { ...hit, cached: true }

      const causes: { provider: string; error: string }[] = []
      for (const p of providers) {
        try {
          const text = await p.generate(req)
          const value = { text, provider: p.name, model: p.model }
          cache?.set(key, value)
          return { ...value, cached: false }
        } catch (e) {
          causes.push({ provider: p.name, error: e instanceof Error ? e.message : String(e) })
        }
      }
      throw new LLMUnavailableError(causes)
    },
  }
}
