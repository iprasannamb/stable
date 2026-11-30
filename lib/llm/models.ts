/**
 * Approved models per provider. Targets can only pick from this list, and the sandbox routes reject anything
 * else, so a caller can't point our API keys at arbitrary (or expensive) models.
 */
export const MODEL_CATALOG = {
  groq: ["llama-3.1-8b-instant", "llama-3.3-70b-versatile", "meta-llama/llama-4-scout-17b-16e-instruct"],
  gemini: ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-flash"],
} as const

export const PROVIDERS = ["auto", "groq", "gemini"] as const
export type ProviderChoice = (typeof PROVIDERS)[number]

export const MAX_TOKENS_LIMIT = 2048

/** "default" means the provider's configured model; otherwise the id must be in the catalog for that provider. */
export function isApprovedModel(provider: ProviderChoice, model: string) {
  if (model === "default") return true
  if (provider === "auto") return false // a specific model needs a specific provider
  return (MODEL_CATALOG[provider] as readonly string[]).includes(model)
}
