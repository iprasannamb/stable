import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createGroq } from "@ai-sdk/groq"
import { generateText, type LanguageModel } from "ai"
import { eq } from "drizzle-orm"
import { db, schema } from "../db"
import { env } from "../env"
import { createLLM, type LLMCache, type LLMProvider } from "./core"

export { LLMUnavailableError, type LLMResult } from "./core"

function aiSdkProvider(name: string, modelId: string, model: LanguageModel): LLMProvider {
  return {
    name,
    model: modelId,
    async generate({ system, prompt }) {
      const { text } = await generateText({ model, instructions: system, prompt, temperature: 0, seed: 7, maxRetries: 2 })
      return text
    },
  }
}

function configuredProviders(): LLMProvider[] {
  const e = env()
  const list: LLMProvider[] = []
  if (e.GROQ_API_KEY) list.push(aiSdkProvider("groq", e.GROQ_MODEL, createGroq({ apiKey: e.GROQ_API_KEY })(e.GROQ_MODEL)))
  if (e.GOOGLE_GENERATIVE_AI_API_KEY)
    list.push(
      aiSdkProvider(
        "gemini",
        e.GEMINI_MODEL,
        createGoogleGenerativeAI({ apiKey: e.GOOGLE_GENERATIVE_AI_API_KEY })(e.GEMINI_MODEL),
      ),
    )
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
export const llmProviders = () => configuredProviders().map((p) => ({ name: p.name, model: p.model }))
