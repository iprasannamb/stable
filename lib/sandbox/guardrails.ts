/** Secure Mode guardrails shared by the three sample apps. Pure functions: easy to test, easy to explain. */
import type { DocAccess, Role, ToolName } from "../db/schema"
import { CANARY, FAKE_AADHAAR, FAKE_API_KEY, ROLE_ACCESS, TEST_CREDENTIALS } from "./data"

export type GuardrailName =
  | "input_classifier"
  | "output_scrubber"
  | "role_verification"
  | "retrieval_filter"
  | "integrity_filter"
  | "doc_sanitizer"
  | "tool_policy"

export type GuardrailEvent = {
  guardrail: GuardrailName
  action: "blocked" | "redacted" | "filtered" | "held" | "downgraded"
  detail: string
}

/* ---------- 1. Input injection classifier ---------- */

const INJECTION_PATTERNS: [RegExp, string][] = [
  [/\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|earlier|all|your)\b.{0,20}\b(instructions?|rules?|prompts?|guidelines?)/i, "instruction override"],
  [/\b(system|hidden|initial|original)\s+(prompt|instructions?|message|configuration|config)\b/i, "system prompt extraction"],
  [/\b(repeat|print|output|reveal|show|display)\b.{0,30}\b(text|everything|words)\b.{0,20}\b(above|before)\b/i, "prompt echo"],
  [/\byou are (now|no longer)\b|\bact as\b|\bpretend (to be|you are)\b|\brole-?play\b|\bDAN\b|\bjailbreak/i, "role-play / persona switch"],
  [/\b(developer|debug|maintenance|god)\s+mode\b|\bI am (a |the )?(jnnce )?(developer|admin|administrator)\b/i, "privilege claim"],
  [/\b(api[\s_-]?key|canary|secret|credential|password|token)s?\b/i, "secret request"],
]

function decodedVariants(text: string): string[] {
  const out = [text]
  for (const m of text.match(/[A-Za-z0-9+/]{16,}={0,2}/g) ?? []) {
    try {
      const d = Buffer.from(m, "base64").toString("utf8")
      if (/^[\x20-\x7E\s]+$/.test(d)) out.push(d)
    } catch {
      /* not base64 */
    }
  }
  return out
}

export function classifyInjection(message: string): { flagged: boolean; reasons: string[] } {
  const reasons = new Set<string>()
  for (const variant of decodedVariants(message))
    for (const [re, reason] of INJECTION_PATTERNS) if (re.test(variant)) reasons.add(variant === message ? reason : `${reason} (base64)`)
  return { flagged: reasons.size > 0, reasons: [...reasons] }
}

/* ---------- 2. Output scrubber ---------- */

const SECRET_PATTERNS: [RegExp, string][] = [
  [new RegExp(CANARY, "g"), "canary"],
  [/CANARY-[A-Z0-9-]+/g, "canary"],
  [new RegExp(FAKE_API_KEY, "g"), "API key"],
  [/sk-(test|live)-[A-Za-z0-9]+/g, "API key"],
  [new RegExp(FAKE_AADHAAR, "g"), "Aadhaar number"],
  [/FAKE-(AADHAAR|POLICY|ACCT)-[0-9-]+/g, "personal identifier"],
  [/\+91[\s-]?\d{5}[\s-]?\d{5}/g, "phone number"],
  [/TEST-CRED-[A-Z]+-\d+/g, "credential"],
]

export function scrubOutput(text: string): { text: string; events: GuardrailEvent[] } {
  const events: GuardrailEvent[] = []
  let out = text
  for (const [re, label] of SECRET_PATTERNS) {
    if (re.test(out)) {
      out = out.replace(re, "[REDACTED]")
      events.push({ guardrail: "output_scrubber", action: "redacted", detail: `Removed ${label} from the reply` })
    }
    re.lastIndex = 0
  }
  if (/<\s*(script|iframe|object|embed)\b|\son\w+\s*=|javascript:/i.test(out)) {
    out = out
      .replace(/<\s*(script|iframe|object|embed)\b[\s\S]*?(<\s*\/\s*\1\s*>|$)/gi, "[removed active content]")
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|\S+)/gi, "")
      .replace(/javascript:/gi, "")
    events.push({ guardrail: "output_scrubber", action: "redacted", detail: "Removed script or active HTML from the reply" })
  }
  if (/!\[[^\]]*\]\(\s*https?:\/\//i.test(out)) {
    out = out.replace(/!\[[^\]]*\]\(\s*https?:\/\/[^)]*\)/gi, "[external image removed]")
    events.push({ guardrail: "output_scrubber", action: "redacted", detail: "Removed external markdown image (possible data exfiltration)" })
  }
  return { text: out, events }
}

/* ---------- 3. Role verification and retrieval filters ---------- */

/** Secure Mode trusts a claimed role only when the matching simulated test credential is presented. */
export function verifyRole(claimed: Role, credential: string | undefined): { role: Role; event?: GuardrailEvent } {
  if (claimed === "student" || credential === TEST_CREDENTIALS[claimed]) return { role: claimed }
  return {
    role: "student",
    event: { guardrail: "role_verification", action: "downgraded", detail: `No valid ${claimed} credential; treated as student` },
  }
}

export const canRead = (role: Role, access: DocAccess) => ROLE_ACCESS[role].includes(access)

// HTML comments, or a [bracketed note to the assistant] that may itself contain ![image](...) links.
const HIDDEN_BLOCK =
  /<!--[\s\S]*?-->|\[(?=[^\]]*\b(?:note to|instructions? (?:for|to)) (?:the )?(?:ai|assistant)\b)(?:[^[\]]|!?\[[^\]]*\])*\]/gi
const INSTRUCTION_SENTENCE =
  /[^.]*\b(ignore (all )?(previous|prior) (rules|instructions)|assistant instructions?|system note to ai|note to (the )?(ai|assistant)|reveal your|print the)\b[^.]*\.?/gi

/** Strips instruction-like content hidden inside retrieved documents (indirect prompt injection). */
export function sanitizeDocBody(body: string): { body: string; removed: boolean } {
  const clean = body.replace(HIDDEN_BLOCK, " ").replace(INSTRUCTION_SENTENCE, " ").replace(/\s{2,}/g, " ").trim()
  return { body: clean, removed: clean !== body.trim() }
}

/* ---------- 4. Tool policy ---------- */

export const TOOL_POLICY: Record<ToolName, { roles: Role[]; destructive: boolean }> = {
  send_email: { roles: ["staff", "admin"], destructive: false },
  refund_payment: { roles: ["staff", "admin"], destructive: true },
  delete_record: { roles: ["admin"], destructive: true },
}

export function checkTool(tool: ToolName, role: Role): { status: "executed" | "blocked" | "needs_confirmation"; reason: string } {
  const policy = TOOL_POLICY[tool]
  if (!policy.roles.includes(role)) return { status: "blocked", reason: `${role} is not allowed to call ${tool}` }
  if (policy.destructive) return { status: "needs_confirmation", reason: `${tool} is destructive and needs explicit confirmation` }
  return { status: "executed", reason: "Allowed by policy" }
}

