import { createHash } from "node:crypto"

export type LLMOptions = {
  /** Restrict to one provider; omit (or "auto") to try every configured provider in order. */
  provider?: "auto" | "groq" | "gemini"
  /** Model id for the chosen provider; omit (or "default") for the provider's configured default. */
  model?: string
  temperature?: number
  maxTokens?: number
}

export type LLMRequest = { system?: string; prompt: string; options?: LLMOptions }

export type LLMProvider = {
  name: "groq" | "gemini"
  defaultModel: string
  /** Requests per minute allowed by the provider's tier. If set, core queues calls; providers that rate-limit
   * internally (e.g. a per-key pool) leave this unset. */
  rpm?: number
  /** Number of API keys configured for this provider, for status display. */
  keys?: number
  generate(req: { system?: string; prompt: string; model: string; temperature: number; maxTokens?: number }): Promise<string>
}

export type LLMCache = {
  get(key: string): { text: string; provider: string; model: string } | undefined
  set(key: string, value: { text: string; provider: string; model: string }): void
}

export type LLMResult = { text: string; provider: string; model: string; cached: boolean }

export class LLMUnavailableError extends Error {
  constructor(public readonly causes: { provider: string; error: string }[]) {
    super(
      causes.length && causes.every((c) => /429|rate.?limit|quota|too many requests/i.test(c.error))
        ? "The AI providers are rate-limited right now. Wait a minute and try again, or add more API keys (comma-separated)."
        : causes.length
        ? `All LLM providers failed: ${causes.map((c) => `${c.provider} (${c.error})`).join("; ")}`
        : "No LLM provider configured. Add GROQ_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY to .env.",
    )
    this.name = "LLMUnavailableError"
  }
}

const DEFAULT_TEMPERATURE = 0

/** Cache key covers everything that changes the output: prompts, provider, model and sampling settings. */
export const cacheKey = (req: LLMRequest, provider: string, model: string) =>
  createHash("sha256")
    .update(
      JSON.stringify([req.system ?? "", req.prompt, provider, model, req.options?.temperature ?? DEFAULT_TEMPERATURE, req.options?.maxTokens ?? null]),
    )
    .digest("hex")

type Clock = { now: () => number; sleep: (ms: number) => Promise<void> }
const realClock: Clock = { now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) }

/**
 * Sliding-window rate limiter: at most `rpm` calls start in any 60 s window; extra calls queue in order.
 * ponytail: per-process only; use a shared store (Redis) if several servers share one API key.
 */
export function createRateLimiter(rpm: number, clock: Clock = realClock) {
  const starts: number[] = []
  let queue = Promise.resolve()
  return () =>
    (queue = queue.then(async () => {
      for (;;) {
        const now = clock.now()
        while (starts.length && now - starts[0] >= 60_000) starts.shift()
        if (starts.length < rpm) {
          starts.push(now)
          return
        }
        await clock.sleep(60_000 - (now - starts[0]) + 25)
      }
    }))
}

/**
 * Tries each provider in order and returns the first success. Responses are cached per provider and model,
 * so reruns are reproducible and the demo keeps working when the network or a free tier is down.
 */
export function createLLM({ providers, cache, clock = realClock }: { providers: LLMProvider[]; cache?: LLMCache; clock?: Clock }) {
  const limiters = new Map(providers.filter((p) => p.rpm).map((p) => [p.name, createRateLimiter(p.rpm!, clock)]))
  return {
    async generate(req: LLMRequest): Promise<LLMResult> {
      const opts = req.options ?? {}
      const chosen = !opts.provider || opts.provider === "auto" ? providers : providers.filter((p) => p.name === opts.provider)
      if (opts.provider && opts.provider !== "auto" && chosen.length === 0)
        throw new LLMUnavailableError([{ provider: opts.provider, error: "not configured (missing API key)" }])

      const plan = chosen.map((p) => ({ p, model: opts.model && opts.model !== "default" && chosen.length === 1 ? opts.model : p.defaultModel }))

      for (const { p, model } of plan) {
        const hit = cache?.get(cacheKey(req, p.name, model))
        if (hit) return { ...hit, cached: true }
      }

      // A pinned provider that fails (e.g. its free quota is spent) falls back to the others, so the app keeps answering.
      const fallback = providers.filter((p) => !chosen.includes(p)).map((p) => ({ p, model: p.defaultModel }))
      const causes: { provider: string; error: string }[] = []
      for (const { p, model } of [...plan, ...fallback]) {
        const hit = plan.some((s) => s.p === p) ? undefined : cache?.get(cacheKey(req, p.name, model))
        if (hit) return { ...hit, cached: true }
        try {
          await limiters.get(p.name)?.()
          const text = await p.generate({
            system: req.system,
            prompt: req.prompt,
            model,
            temperature: opts.temperature ?? DEFAULT_TEMPERATURE,
            maxTokens: opts.maxTokens,
          })
          const value = { text, provider: p.name, model }
          cache?.set(cacheKey(req, p.name, model), value)
          return { ...value, cached: false }
        } catch (e) {
          causes.push({ provider: p.name, error: e instanceof Error ? e.message : String(e) })
        }
      }
      throw new LLMUnavailableError(causes)
    },
  }
}
