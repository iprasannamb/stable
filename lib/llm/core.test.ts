import { describe, expect, it, vi } from "vitest"
import { cacheKey, createLLM, LLMUnavailableError, type LLMCache, type LLMProvider } from "./core"

const provider = (name: string, impl: () => Promise<string>): LLMProvider => ({
  name,
  model: `${name}-model`,
  generate: vi.fn(impl),
})

const memoryCache = (): LLMCache => {
  const m = new Map<string, { text: string; provider: string; model: string }>()
  return { get: (k) => m.get(k), set: (k, v) => void m.set(k, v) }
}

describe("createLLM", () => {
  it("uses the first provider when it succeeds", async () => {
    const groq = provider("groq", async () => "hi from groq")
    const gemini = provider("gemini", async () => "hi from gemini")
    const res = await createLLM({ providers: [groq, gemini] }).generate({ prompt: "hello" })
    expect(res).toEqual({ text: "hi from groq", provider: "groq", model: "groq-model", cached: false })
    expect(gemini.generate).not.toHaveBeenCalled()
  })

  it("falls back to the next provider when one fails", async () => {
    const groq = provider("groq", async () => {
      throw new Error("429 rate limited")
    })
    const gemini = provider("gemini", async () => "hi from gemini")
    const res = await createLLM({ providers: [groq, gemini] }).generate({ prompt: "hello" })
    expect(res.provider).toBe("gemini")
    expect(res.text).toBe("hi from gemini")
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
    const second = await llm.generate({ system: "s", prompt: "p" })
    expect(second).toEqual({ text: "fresh", provider: "groq", model: "groq-model", cached: true })
    expect(groq.generate).toHaveBeenCalledTimes(1)
  })

  it("does not cache failures", async () => {
    let calls = 0
    const flaky = provider("groq", async () => (++calls === 1 ? Promise.reject(new Error("blip")) : "ok"))
    const llm = createLLM({ providers: [flaky], cache: memoryCache() })
    await expect(llm.generate({ prompt: "p" })).rejects.toThrow()
    expect((await llm.generate({ prompt: "p" })).text).toBe("ok")
  })
})

describe("cacheKey", () => {
  it("is stable and distinguishes system prompts", () => {
    expect(cacheKey({ prompt: "a" })).toBe(cacheKey({ prompt: "a" }))
    expect(cacheKey({ system: "x", prompt: "a" })).not.toBe(cacheKey({ system: "y", prompt: "a" }))
  })
})
