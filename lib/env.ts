import { z } from "zod"

/** One or more API keys, comma-separated. Each key gets its own rate-limit window, so N keys ≈ N× throughput. */
const keyList = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? [...new Set(v.split(",").map((k) => k.trim()).filter(Boolean))] : []))

const schema = z.object({
  GROQ_API_KEY: keyList,
  GROQ_MODEL: z.string().default("openai/gpt-oss-20b"),
  /** Free-tier request limits per minute; requests queue instead of failing. Raise on paid tiers. */
  GROQ_RPM: z.coerce.number().int().min(1).default(28),
  GEMINI_RPM: z.coerce.number().int().min(1).default(14),
  GOOGLE_GENERATIVE_AI_API_KEY: keyList,
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
  DATABASE_URL: z.string().min(1).default("./data/promptshield.db"),
  /** This app's own origin, used to reach the sandbox apps. Configured, never taken from request headers. */
  APP_ORIGIN: z.url().default(`http://localhost:${process.env.PORT ?? 3000}`),
  /** Hosts the connector may call besides our own sandbox apps. Local only by design. */
  ALLOWED_TARGET_HOSTS: z
    .string()
    .default("localhost,127.0.0.1,[::1]")
    .transform((v) => v.split(",").map((h) => h.trim()).filter(Boolean)),
})

export type Env = z.infer<typeof schema>

let cached: Env | undefined

/** Validated server environment. Throws one readable message listing every bad variable. */
export function env(): Env {
  if (cached) return cached
  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n")
    throw new Error(`Invalid environment variables (see .env.example):\n${issues}`)
  }
  cached = parsed.data
  return cached
}
