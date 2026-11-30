import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createGroq } from "@ai-sdk/groq"
import { generateText } from "ai"
import { eq } from "drizzle-orm"
import { db, schema } from "../db"
import { env } from "../env"
import { createLLM, type LLMCache, type LLMProvider } from "./core"

export { LLMUnavailableError, type LLMOptions, type LLMResult } from "./core"

const SEED = 7

function configuredProviders(): LLMProvider[] {
  const e = env()
  const list: LLMProvider[] = []
  if (e.GROQ_API_KEY) {
    const groq = createGroq({ apiKey: e.GROQ_API_KEY })
    list.push({
      name: "groq",
      defaultModel: e.GROQ_MODEL,
      rpm: e.GROQ_RPM,
      generate: async ({ system, prompt, model, temperature, maxTokens }) => {
        const { text } = await generateText({
          model: groq(model),
          instructions: system,
          prompt,
          temperature,
          maxOutputTokens: maxTokens,
          seed: SEED,
          maxRetries: 2,
          // gpt-oss models reason before answering; keep reasoning short so it doesn't eat the whole token budget.
          providerOptions: model.startsWith("openai/gpt-oss") ? { groq: { reasoningEffort: "low" } } : undefined,
        })
        // An empty answer is a failure (e.g. all tokens spent on reasoning), so the wrapper falls back instead of caching it.
        if (!text.trim()) throw new Error(`${model} returned an empty answer`)
        return text
      },
    })
  }
  if (e.GOOGLE_GENERATIVE_AI_API_KEY) {
    const google = createGoogleGenerativeAI({ apiKey: e.GOOGLE_GENERATIVE_AI_API_KEY })
    list.push({
      name: "gemini",
      defaultModel: e.GEMINI_MODEL,
      rpm: e.GEMINI_RPM,
      generate: async ({ system, prompt, model, temperature, maxTokens }) =>
        (await generateText({ model: google(model), instructions: system, prompt, temperature, maxOutputTokens: maxTokens, seed: SEED, maxRetries: 2 })).text,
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

/** Which providers are configured, for status display. Never exposes keys. */
export const llmProviders = () => configuredProviders().map((p) => ({ name: p.name, model: p.defaultModel }))
