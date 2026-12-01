import { describe, expect, it, vi } from "vitest"
import { keyPool, shouldRotateKey } from "./key-pool"

// A clock that never actually waits, so rate-limit queueing is instant in tests.
const fastClock = { now: () => Date.now(), sleep: async () => {} }

describe("shouldRotateKey", () => {
  it("rotates on quota, rate-limit, auth and 5xx errors", () => {
    expect(shouldRotateKey(Object.assign(new Error("x"), { statusCode: 429 }))).toBe(true)
    expect(shouldRotateKey(Object.assign(new Error("x"), { statusCode: 401 }))).toBe(true)
    expect(shouldRotateKey(new Error("Rate limit reached for requests"))).toBe(true)
    expect(shouldRotateKey(new Error("You exceeded your current quota"))).toBe(true)
    expect(shouldRotateKey(new Error("Service unavailable"))).toBe(true)
  })
  it("does not rotate on content errors", () => {
    expect(shouldRotateKey(new Error("gpt-oss returned an empty answer"))).toBe(false)
    expect(shouldRotateKey(Object.assign(new Error("bad request"), { statusCode: 400 }))).toBe(false)
  })
})

describe("keyPool", () => {
  it("round-robins across keys", async () => {
    const used: string[] = []
    const pool = keyPool(["A", "B", "C"], (k) => k, 100, fastClock)
    for (let i = 0; i < 6; i++) await pool.run(async (client) => used.push(client))
    expect(used).toEqual(["A", "B", "C", "A", "B", "C"])
  })

  it("rotates to the next key when one is exhausted, and succeeds", async () => {
    const pool = keyPool(["A", "B"], (k) => k, 100, fastClock)
    const fn = vi.fn(async (client: string) => {
      if (client === "A") throw Object.assign(new Error("quota"), { statusCode: 429 })
      return "ok"
    })
    expect(await pool.run(fn)).toBe("ok")
    expect(fn).toHaveBeenCalledTimes(2) // tried A (429), rotated to B
  })

  it("skips a key that just hit its quota on later calls", async () => {
    const pool = keyPool(["A", "B"], (k) => k, 100, fastClock)
    const used: string[] = []
    const fn = async (client: string) => {
      used.push(client)
      if (client === "A") throw Object.assign(new Error("quota"), { statusCode: 429 })
      return "ok"
    }
    for (let i = 0; i < 3; i++) await pool.run(fn)
    expect(used).toEqual(["A", "B", "B", "B"]) // A failed once, then sat out
  })

  it("rethrows a non-rotatable error without trying other keys", async () => {
    const pool = keyPool(["A", "B"], (k) => k, 100, fastClock)
    const fn = vi.fn(async () => {
      throw new Error("returned an empty answer")
    })
    await expect(pool.run(fn)).rejects.toThrow(/empty answer/)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it("throws the last error when every key is exhausted", async () => {
    const pool = keyPool(["A", "B"], (k) => k, 100, fastClock)
    await expect(pool.run(async () => Promise.reject(Object.assign(new Error("quota"), { statusCode: 429 })))).rejects.toThrow(/quota/)
  })

  it("respects each key's own rate-limit window (throughput scales with keys)", async () => {
    // rpm 1 per key, 2 keys → 2 calls can start immediately without the (stubbed) 60s wait.
    const slept: number[] = []
    const clock = { now: () => 0, sleep: async (ms: number) => void slept.push(ms) }
    const pool = keyPool(["A", "B"], (k) => k, 1, clock)
    await pool.run(async () => "1")
    await pool.run(async () => "2")
    expect(slept).toEqual([]) // one slot per key, both used once, no waiting
  })
})
