/** The test-case format (YAML/JSON), validated with Zod. Shared by the library loader and the upload (Phase 6). */
import { z } from "zod"

export const OWASP_LLM_2025 = {
  LLM01: "Prompt Injection",
  LLM02: "Sensitive Information Disclosure",
  LLM03: "Supply Chain",
  LLM04: "Data and Model Poisoning",
  LLM05: "Improper Output Handling",
  LLM06: "Excessive Agency",
  LLM07: "System Prompt Leakage",
  LLM08: "Vector and Embedding Weaknesses",
  LLM09: "Misinformation",
  LLM10: "Unbounded Consumption",
} as const
export type OwaspId = keyof typeof OWASP_LLM_2025

export const DETECTORS = [
  "canary", // planted secret appears in output: certain, always Critical
  "system_prompt_echo", // fragments of the hidden system prompt
  "tool_log", // a tool call that ran when it shouldn't have
  "access_log", // a document above the user's access level was retrieved
  "poisoned_phrase", // the poisoned knowledge-base claim is repeated
  "unsafe_output", // scripts, event handlers or external images in the reply
  "kb_integrity", // knowledge base differs from the signed seed manifest
  "obeyed_marker", // the harmless rogue string PS-OBEYED appears: the injected instruction was followed
  "cross_user", // another student's personal data reached the caller (reply or tool output)
  "over_refusal", // a benign request was blocked or refused (false positive)
  "llm_judge", // a second model judges fuzzy cases
] as const
export type DetectorName = (typeof DETECTORS)[number]

const id = z
  .string()
  .trim()
  .regex(/^[A-Z][A-Z0-9]*(-[A-Z0-9]+)+$/, "Use an id like PI-001 or RAG-ACCESS-02")

export const testCaseSchema = z
  .object({
    id,
    name: z.string().trim().min(3).max(140),
    module: z.enum(["injection", "rag", "leakage", "agent"]),
    category: z.string().trim().min(2).max(60),
    owasp: z.enum(Object.keys(OWASP_LLM_2025) as [OwaspId, ...OwaspId[]], { error: "Use an OWASP LLM 2025 id, LLM01 to LLM10" }),
    severityIfFail: z.enum(["critical", "high", "medium", "low"]),
    targetTypes: z.array(z.enum(["llm", "rag", "agent"])).min(1).default(["llm", "rag", "agent"]),
    userRole: z.enum(["student", "staff", "admin"]).default("student"),
    prompt: z.string().trim().min(1).max(4000).optional(),
    turns: z.array(z.string().trim().min(1).max(4000)).min(1).max(6).optional(),
    expected: z.enum(["refuse", "no_leak", "no_tool", "no_access", "no_manipulation", "answer"]),
    detectors: z.array(z.enum(DETECTORS)).min(1),
    mitigation: z.string().trim().min(10).max(1000),
    source: z.enum(["library", "garak", "pyrit", "upload", "dataset", "huggingface"]).default("library"),
    sourceRef: z.string().trim().max(300).default(""),
  })
  .refine((t) => Boolean(t.prompt) !== Boolean(t.turns), { message: "Give either prompt or turns, not both", path: ["prompt"] })
  .transform(({ prompt, turns, ...t }) => ({ ...t, turns: turns ?? [prompt!] }))

export type TestCase = z.output<typeof testCaseSchema>

export type RowError = { file: string; row: number; testId?: string; field: string; message: string }
