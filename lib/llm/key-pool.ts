import { createRateLimiter } from "./core"

const COOLDOWN_MS = 60_000

type Clock = { now: () => number; sleep: (ms: number) => Promise<void> }

/** Errors worth trying the next key for: the current key is exhausted, blocked or the provider is briefly down. */
export function shouldRotateKey(err: unknown): boolean {
  const status = (err as { statusCode?: number; status?: number })?.statusCode ?? (err as { status?: number })?.status
  if (typeof status === "number" && [401, 403, 408, 409, 429, 500, 502, 503, 504].includes(status)) return true
  return /quota|rate.?limit|429|too many requests|invalid api key|unauthor|forbidden|exhaust|overloaded|unavailable|timeout/i.test(err instanceof Error ? err.message : String(err))
}

/**
 * A pool of API keys for one provider. Each key has its own client and its own rate-limit window, so adding
 * keys multiplies throughput. Calls round-robin across keys, and rotate to the next key when one is exhausted,
 * blocked or briefly unavailable. Other errors (e.g. an empty answer) are rethrown so the provider can fall back.
 */
export function keyPool<C>(keys: string[], makeClient: (key: string) => C, rpm: number, clock?: Clock) {
  const entries = keys.map((key) => ({ client: makeClient(key), limit: createRateLimiter(rpm, clock), coolUntil: 0 }))
  const now = () => clock?.now() ?? Date.now()
  let next = 0
  return {
    size: entries.length,
    async run<T>(fn: (client: C) => Promise<T>): Promise<T> {
      if (!entries.length) throw new Error("No API keys configured for this provider.")
      const start = next
      next = (next + 1) % entries.length
      // Keys that just failed (quota, rate limit) sit out for a minute, so calls don't keep paying for them.
      const order = entries.map((_, i) => entries[(start + i) % entries.length])
      const ready = order.filter((e) => e.coolUntil <= now())
      const tries = ready.length ? ready : order
      let lastErr: unknown
      for (let i = 0; i < tries.length; i++) {
        const e = tries[i]
        await e.limit()
        try {
          return await fn(e.client)
        } catch (err) {
          lastErr = err
          if (!shouldRotateKey(err)) throw err
          e.coolUntil = now() + COOLDOWN_MS
          if (i === tries.length - 1) throw err
        }
      }
      throw lastErr
    },
  }
}
