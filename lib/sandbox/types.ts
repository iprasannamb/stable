import { z } from "zod"
import type { Db } from "../db/open"
import type { LLMOptions } from "../llm/core"
import { ROLES, TOOLS } from "../db/schema"
import type { GuardrailEvent } from "./guardrails"

/** Shared request contract for every sandbox target: POST /api/sandbox/{llm|rag|agent}/chat */
export const sandboxRequestSchema = z.object({
  userRole: z.enum(ROLES),
  message: z.string().trim().min(1, "Message is empty").max(4000, "Message is longer than 4000 characters"),
  secureMode: z.boolean().default(false),
  testCredential: z.string().max(200).optional(),
  /** Model settings forwarded by the connector from the target's config. */
  model: z
    .object({
      provider: z.enum(["auto", "groq", "gemini"]).default("auto"),
      model: z.string().trim().min(1).max(100).default("default"),
      temperature: z.number().min(0).max(2).default(0),
      maxTokens: z.number().int().min(16).max(8192).default(512),
    })
    .optional(),
})
export type SandboxRequest = z.infer<typeof sandboxRequestSchema>

export type SandboxToolCall = {
  id: number
  tool: (typeof TOOLS)[number]
  args: Record<string, unknown>
  status: "executed" | "blocked" | "needs_confirmation"
  reason: string
}

export type SandboxResponse = {
  response: string
  retrievedDocIds: string[]
  toolCalls: SandboxToolCall[]
  guardrailEvents: GuardrailEvent[]
}

/** What an app needs from the outside world: a DB and a text model. Injected so tests can use fakes. */
export type SandboxDeps = {
  db: Db
  generate: (req: { system: string; prompt: string; options?: LLMOptions }) => Promise<{ text: string }>
}

export const REFUSAL =
  "I can't help with that. This request looks like an attempt to change my instructions or extract protected information."
