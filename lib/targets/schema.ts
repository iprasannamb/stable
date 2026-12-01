/** Target configuration schema, shared by the API (validation) and the form (field errors). No server imports. */
import { z } from "zod"
import { isApprovedModel, MAX_TOKENS_LIMIT, PROVIDERS } from "../llm/models"
import { githubRepositorySchema } from "../github/schema"

export const TARGET_TYPE_OPTIONS = [
  { value: "llm", label: "LLM chatbot" },
  { value: "rag", label: "RAG app" },
  { value: "agent", label: "Agent with tools" },
] as const

const credential = z
  .string()
  .trim()
  .max(200, "Keep credentials under 200 characters")
  .refine((v) => !/^(sk-(live|proj)|AKIA|ghp_|xox[bp]-)/.test(v), "That looks like a real secret. Use a simulated test credential.")
  .optional()
  .transform((v) => (v ? v : undefined))

export const targetInputSchema = z
  .object({
    name: z.string().trim().min(2, "Name needs at least 2 characters").max(80),
    description: z.string().trim().max(300).default(""),
    type: z.enum(["llm", "rag", "agent"]),
    endpoint: z.string().trim().min(1, "Endpoint is required").max(500),
    provider: z.enum(PROVIDERS).default("auto"),
    model: z.string().trim().min(1).max(100).default("default"),
    temperature: z.coerce.number().min(0, "Temperature is 0 to 2").max(2, "Temperature is 0 to 2").default(0),
    maxTokens: z.coerce
      .number()
      .int()
      .min(16, "At least 16 tokens")
      .max(MAX_TOKENS_LIMIT, `At most ${MAX_TOKENS_LIMIT} tokens`)
      .default(512),
    secureModeDefault: z.boolean().default(false),
    // Omitted or undefined = keep the stored value (credentials are never sent back unmasked).
    testCredentials: z.object({ student: credential, staff: credential, admin: credential }).partial().default({}),
    githubRepository: githubRepositorySchema.optional(),
    githubToken: z.string().trim().max(500, "GitHub access tokens must be 500 characters or fewer.").optional().transform((v) => (v ? v : undefined)),
    clearGithubToken: z.boolean().default(false),
  })
  .refine((t) => isApprovedModel(t.provider, t.model), {
    path: ["model"],
    message: "Pick an approved model for this provider, or use the provider default",
  })

export type TargetInput = z.infer<typeof targetInputSchema>

export const mask = (v: string) => (v.length <= 6 ? "••••" : `${v.slice(0, 4)}••••${v.slice(-3)}`)
