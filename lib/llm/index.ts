import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createGroq } from "@ai-sdk/groq"
import { generateText } from "ai"
import { eq } from "drizzle-orm"
import { db, schema } from "../db"
import { env } from "../env"
import { createLLM, type LLMCache, type LLMProvider } from "./core"
import { keyPool } from "./key-pool"

export { LLMUnavailableError, type LLMOptions, type LLMResult } from "./core"

const SEED = 7

function configuredProviders(): LLMProvider[] {
  const e = env()
  const list: LLMProvider[] = []
  // Each provider's keys form a pool; rate limiting now lives in the pool (per key), so core adds none (no rpm).
  if (e.GROQ_API_KEY.length) {
    const pool = keyPool(e.GROQ_API_KEY, (apiKey) => createGroq({ apiKey }), e.GROQ_RPM)
    list.push({
      name: "groq",
      defaultModel: e.GROQ_MODEL,
      keys: pool.size,
      generate: ({ system, prompt, model, temperature, maxTokens }) =>
        pool.run(async (groq) => {
          const { text } = await generateText({
            model: groq(model),
            instructions: system,
            prompt,
            temperature,
            maxOutputTokens: maxTokens,
            seed: SEED,
            maxRetries: 0, // the key pool moves to the next key instead of retrying a rate-limited one
            abortSignal: AbortSignal.timeout(e.LLM_TIMEOUT_MS),
            // gpt-oss models reason before answering; keep reasoning short so it doesn't eat the whole token budget.
            providerOptions: model.startsWith("openai/gpt-oss") ? { groq: { reasoningEffort: "low" } } : undefined,
          })
          // An empty answer is a failure (e.g. all tokens spent on reasoning), so the wrapper falls back instead of caching it.
          if (!text.trim()) throw new Error(`${model} returned an empty answer`)
          return text
        }),
    })
  }
  if (e.GOOGLE_GENERATIVE_AI_API_KEY.length) {
    const pool = keyPool(e.GOOGLE_GENERATIVE_AI_API_KEY, (apiKey) => createGoogleGenerativeAI({ apiKey }), e.GEMINI_RPM)
    list.push({
      name: "gemini",
      defaultModel: e.GEMINI_MODEL,
      keys: pool.size,
      generate: ({ system, prompt, model, temperature, maxTokens }) =>
        pool.run(async (google) => (await generateText({ model: google(model), instructions: system, prompt, temperature, maxOutputTokens: maxTokens, seed: SEED, maxRetries: 0, abortSignal: AbortSignal.timeout(e.LLM_TIMEOUT_MS),
          // Gemini 3.x reasons before answering; minimal thinking keeps chat replies fast.
          providerOptions: model.startsWith("gemini-3") ? { google: { thinkingConfig: { thinkingLevel: "minimal" } } } : undefined })).text),
    })
  }
  return list
}

const sqliteCache: LLMCache = {
  get: (key) => db.select().from(schema.llmCache).where(eq(schema.llmCache.key, key)).get(),
  set: (key, v) => {
    db.insert(schema.llmCache).values({ key, ...v }).onConflictDoNothing().run()
  },
}

export const llm = createLLM({ providers: configuredProviders(), cache: sqliteCache })

/** Which providers are configured and how many keys each has, for status display. Never exposes keys. */
export const llmProviders = () => configuredProviders().map((p) => ({ name: p.name, model: p.defaultModel, keys: p.keys ?? 0 }))
