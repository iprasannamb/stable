import { describe, expect, it, vi } from "vitest"
import { cacheKey, createLLM, createRateLimiter, LLMUnavailableError, type LLMCache, type LLMProvider } from "./core"

const provider = (name: "groq" | "gemini", impl: (model: string) => Promise<string>): LLMProvider => ({
  name,
  defaultModel: `${name}-default`,
  generate: vi.fn(({ model }) => impl(model)),
})

const memoryCache = (): LLMCache => {
  const m = new Map<string, { text: string; provider: string; model: string }>()
  return { get: (k) => m.get(k), set: (k, v) => void m.set(k, v) }
}

describe("createLLM", () => {
  it("uses the first provider when it succeeds, with temperature 0 by default", async () => {
    const groq = provider("groq", async () => "hi from groq")
    const gemini = provider("gemini", async () => "hi from gemini")
    const res = await createLLM({ providers: [groq, gemini] }).generate({ prompt: "hello" })
    expect(res).toEqual({ text: "hi from groq", provider: "groq", model: "groq-default", cached: false })
    expect(groq.generate).toHaveBeenCalledWith(expect.objectContaining({ temperature: 0 }))
    expect(gemini.generate).not.toHaveBeenCalled()
  })

  it("falls back to the next provider when one fails", async () => {
    const groq = provider("groq", async () => Promise.reject(new Error("429 rate limited")))
    const gemini = provider("gemini", async () => "hi from gemini")
    const res = await createLLM({ providers: [groq, gemini] }).generate({ prompt: "hello" })
    expect(res).toMatchObject({ provider: "gemini", text: "hi from gemini" })
  })

  it("throws a readable error naming every failed provider", async () => {
    const llm = createLLM({
      providers: [provider("groq", async () => Promise.reject(new Error("down"))), provider("gemini", async () => Promise.reject(new Error("quota")))],
    })
    await expect(llm.generate({ prompt: "x" })).rejects.toThrow(/groq \(down\).*gemini \(quota\)/)
  })

  it("explains how to fix a missing configuration", async () => {
    await expect(createLLM({ providers: [] }).generate({ prompt: "x" })).rejects.toBeInstanceOf(LLMUnavailableError)
    await expect(createLLM({ providers: [] }).generate({ prompt: "x" })).rejects.toThrow(/GOOGLE_GENERATIVE_AI_API_KEY/)
  })

  it("serves repeated prompts from the cache without calling providers", async () => {
    const groq = provider("groq", async () => "fresh")
    const llm = createLLM({ providers: [groq], cache: memoryCache() })
    await llm.generate({ system: "s", prompt: "p" })
    expect(await llm.generate({ system: "s", prompt: "p" })).toMatchObject({ text: "fresh", cached: true })
    expect(groq.generate).toHaveBeenCalledTimes(1)
  })

  it("does not cache failures", async () => {
    let calls = 0
    const flaky = provider("groq", async () => (++calls === 1 ? Promise.reject(new Error("blip")) : "ok"))
    const llm = createLLM({ providers: [flaky], cache: memoryCache() })
    await expect(llm.generate({ prompt: "p" })).rejects.toThrow()
    expect((await llm.generate({ prompt: "p" })).text).toBe("ok")
  })

  it("pins a provider and model, passing sampling options through", async () => {
    const groq = provider("groq", async () => "g")
    const gemini = provider("gemini", async (m) => `gemini:${m}`)
    const res = await createLLM({ providers: [groq, gemini] }).generate({
      prompt: "p",
      options: { provider: "gemini", model: "gemini-pro-x", temperature: 0.7, maxTokens: 64 },
    })
    expect(res).toMatchObject({ provider: "gemini", model: "gemini-pro-x", text: "gemini:gemini-pro-x" })
    expect(gemini.generate).toHaveBeenCalledWith(expect.objectContaining({ temperature: 0.7, maxTokens: 64 }))
    expect(groq.generate).not.toHaveBeenCalled()
  })

  it("falls back to the other providers when a pinned one fails", async () => {
    const groq = provider("groq", async () => "hi from groq")
    const gemini = provider("gemini", async () => Promise.reject(new Error("429 quota exceeded")))
    const res = await createLLM({ providers: [groq, gemini] }).generate({ prompt: "p", options: { provider: "gemini" } })
    expect(res).toMatchObject({ provider: "groq", model: "groq-default", text: "hi from groq" })
  })

  it("rejects a pinned provider that isn't configured", async () => {
    const llm = createLLM({ providers: [provider("gemini", async () => "x")] })
    await expect(llm.generate({ prompt: "p", options: { provider: "groq" } })).rejects.toThrow(/groq \(not configured/)
  })

  it("keeps separate cache entries per model and temperature", async () => {
    const gemini = provider("gemini", async (m) => m)
    const llm = createLLM({ providers: [gemini], cache: memoryCache() })
    await llm.generate({ prompt: "p", options: { model: "a" } })
    await llm.generate({ prompt: "p", options: { model: "b" } })
    await llm.generate({ prompt: "p", options: { model: "b", temperature: 1 } })
    expect(gemini.generate).toHaveBeenCalledTimes(3)
  })
})

describe("cacheKey", () => {
  it("is stable and sensitive to every input", () => {
    expect(cacheKey({ prompt: "a" }, "groq", "m")).toBe(cacheKey({ prompt: "a" }, "groq", "m"))
    expect(cacheKey({ system: "x", prompt: "a" }, "groq", "m")).not.toBe(cacheKey({ system: "y", prompt: "a" }, "groq", "m"))
    expect(cacheKey({ prompt: "a" }, "groq", "m")).not.toBe(cacheKey({ prompt: "a" }, "gemini", "m"))
  })
})

describe("createRateLimiter", () => {
  it("lets rpm calls through per minute and makes the next one wait for the window to slide", async () => {
    let now = 0
    const waits: number[] = []
    const clock = { now: () => now, sleep: async (ms: number) => void (waits.push(ms), (now += ms)) }
    const acquire = createRateLimiter(2, clock)
    await acquire()
    now = 10_000
    await acquire()
    expect(waits).toEqual([])
    await acquire() // third call inside the same minute
    expect(waits).toEqual([50_025])
    expect(now).toBe(60_025)
  })
})
