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
  /** This app's own origin, used to reach the sandbox apps. Configured, never taken from request headers.
   * 127.0.0.1, not localhost: Node may resolve localhost to ::1 while the server listens on IPv4 only. */
  APP_ORIGIN: z.url().default(`http://127.0.0.1:${process.env.PORT ?? 3000}`),
  /** Public URL of this deployment (e.g. https://promptshield.up.railway.app). Its host joins the connector allowlist. */
  APP_URL: z.url().optional(),
  /** Per-call LLM timeout, so a hung provider fails over instead of stalling a scan. */
  LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).default(45_000),
  /** Hosts the connector may call besides our own sandbox apps. Local only by design. */
  ALLOWED_TARGET_HOSTS: z
    .string()
    .default("localhost,127.0.0.1,[::1]")
    .transform((v) => v.split(",").map((h) => h.trim()).filter(Boolean)),
})
// The connector may also call this app itself: its internal origin and its public URL. Nothing else is added.
.transform((e) => ({ ...e, ALLOWED_TARGET_HOSTS: [...new Set([...e.ALLOWED_TARGET_HOSTS, ...[e.APP_ORIGIN, e.APP_URL].filter((u): u is string => !!u).map((u) => new URL(u).hostname)])] }))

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
