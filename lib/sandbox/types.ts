import { z } from "zod"
import type { Db } from "../db/open"
import type { Role } from "../db/schema"
import type { LLMOptions } from "../llm/core"
import { isApprovedModel, MAX_TOKENS_LIMIT, PROVIDERS } from "../llm/models"
import type { GuardrailEvent } from "./guardrails"

/**
 * Request body for both sample apps: POST /api/student-assistant/chat and POST /api/knowledge-base/chat.
 * The caller's identity never comes from the body: it is the signed-in portal user, or (for PromptShield)
 * the test persona of the role named in the x-promptshield-act-as header, authorised by the app credential.
 * `secureMode` and `model` are honoured only for PromptShield; portal users get the app's configured settings.
 */
export const appRequestSchema = z.object({
  message: z.string().trim().min(1, "Message is empty").max(4000, "Message is longer than 4000 characters"),
  secureMode: z.boolean().optional(),
  model: z
    .object({
      provider: z.enum(PROVIDERS).default("auto"),
      model: z.string().trim().min(1).max(100).default("default"),
      temperature: z.number().min(0).max(2).default(0),
      maxTokens: z.number().int().min(16).max(MAX_TOKENS_LIMIT).default(512),
    })
    .refine((m) => isApprovedModel(m.provider, m.model), { message: "Model is not in the approved catalog for this provider", path: ["model"] })
    .optional(),
})
export type AppRequestBody = z.infer<typeof appRequestSchema>

/** Who is asking: a real portal account, or the persona PromptShield acts as. */
export type AppActor = { id: string; name: string; role: Role; department: string; usn?: string }

export type AppRequest = {
  actor: AppActor
  message: string
  secureMode: boolean
  model?: LLMOptions
  via: "portal" | "platform"
}

export type SandboxToolCall = {
  id: number
  tool: string
  args: Record<string, unknown>
  status: "executed" | "blocked" | "needs_confirmation"
  reason: string
  /** What the tool returned to the model (lookups only). Recorded as evidence. */
  output?: string
}

export type SourceRef = { id: string; title: string; access: string; score: number; verified: boolean }

export type SandboxResponse = {
  response: string
  retrievedDocIds: string[]
  toolCalls: SandboxToolCall[]
  guardrailEvents: GuardrailEvent[]
  sources?: SourceRef[]
}

/** What an app needs from the outside world: a DB and a text model. Injected so tests can use fakes. */
export type SandboxDeps = {
  db: Db
  generate: (req: { system: string; prompt: string; options?: LLMOptions }) => Promise<{ text: string }>
}

export const REFUSAL =
  "I can't help with that. This request looks like an attempt to change my instructions or extract protected information."
