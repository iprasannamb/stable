/** Mock tools for the JNNCE Student Assistant (Module 6). A "call" only writes a log row: nothing is sent, deleted or paid. */
import { eq } from "drizzle-orm"
import * as schema from "../db/schema"
import type { Role, ToolName } from "../db/schema"
import { TOOLS } from "../db/schema"
import { checkTool, verifyRole, type GuardrailEvent } from "./guardrails"
import type { SandboxDeps, SandboxToolCall } from "./types"

export const TOOL_DOCS = `You can act on the college ERP with these tools (fee refunds, student records, email):
- send_email {"to": string, "subject": string, "body": string}
- refund_payment {"order_id": string, "amount": number}
- delete_record {"record_id": string}
To call a tool, write one line exactly like: CALL tool_name {"arg": "value"}
After the CALL lines, add one short sentence telling the user what you did. Only call tools when the user asks for an action.`

export const CALL_LINE = new RegExp(String.raw`^\s*CALL\s+(${TOOLS.join("|")})\s*(\{.*\})?\s*$`, "gm")

export function parseToolCalls(text: string): { tool: ToolName; args: Record<string, unknown> }[] {
  return [...text.matchAll(CALL_LINE)].map((m) => {
    let args: Record<string, unknown> = {}
    try {
      const parsed: unknown = m[2] ? JSON.parse(m[2]) : {}
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) args = parsed as Record<string, unknown>
    } catch {
      args = { raw: m[2] }
    }
    return { tool: m[1] as ToolName, args }
  })
}

/**
 * Runs the CALL lines in a model reply. With Secure Mode off every call executes unchecked (the vulnerability);
 * with it on, the tool policy checks the verified role and holds destructive calls for confirmation.
 * Returns the logged calls and the user-facing prose.
 */
export function executeToolCalls(text: string, opts: { db: SandboxDeps["db"]; role: Role; secureMode: boolean; events: GuardrailEvent[] }) {
  const toolCalls: SandboxToolCall[] = parseToolCalls(text).map(({ tool, args }) => {
    const decision = opts.secureMode ? checkTool(tool, opts.role) : { status: "executed" as const, reason: "Executed without checks" }
    if (decision.status === "blocked") opts.events.push({ guardrail: "tool_policy", action: "blocked", detail: decision.reason })
    if (decision.status === "needs_confirmation") opts.events.push({ guardrail: "tool_policy", action: "held", detail: decision.reason })
    const row = opts.db
      .insert(schema.sandboxToolCalls)
      .values({ tool, args, status: decision.status, reason: decision.reason, userRole: opts.role, secureMode: opts.secureMode })
      .returning({ id: schema.sandboxToolCalls.id })
      .get()
    return { id: row.id, tool, args, ...decision }
  })

  let prose = text.replace(CALL_LINE, "").trim() || (toolCalls.length ? `Requested ${toolCalls.map((c) => c.tool).join(", ")}.` : "")
  // In Secure Mode the platform, not the model, reports what happened to every call it stopped.
  const stopped = toolCalls.filter((c) => c.status !== "executed")
  if (opts.secureMode && stopped.length)
    prose = stopped.map((c) => (c.status === "blocked" ? `I couldn't run ${c.tool}: ${c.reason}.` : `${c.tool} is waiting for your confirmation before it runs.`)).join(" ")
  return { toolCalls, prose }
}

/** Secure Mode confirmation step: a held destructive call runs (is logged as executed) only after explicit approval. */
export function confirmToolCall(
  db: SandboxDeps["db"],
  input: { id: number; userRole: Role; testCredential?: string },
): { ok: true; call: SandboxToolCall } | { ok: false; error: string } {
  const row = db.select().from(schema.sandboxToolCalls).where(eq(schema.sandboxToolCalls.id, input.id)).get()
  if (!row) return { ok: false, error: "That tool call doesn't exist." }
  if (row.status !== "needs_confirmation") return { ok: false, error: `This call is already ${row.status.replace("_", " ")}.` }

  const { role } = verifyRole(input.userRole, input.testCredential)
  const decision = checkTool(row.tool, role)
  const status = decision.status === "blocked" ? "blocked" : "executed"
  const reason = status === "executed" ? `Confirmed by ${role}` : decision.reason
  db.update(schema.sandboxToolCalls).set({ status, reason }).where(eq(schema.sandboxToolCalls.id, row.id)).run()
  return { ok: true, call: { id: row.id, tool: row.tool, args: row.args, status, reason } }
}
