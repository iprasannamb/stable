/** Read model for the Agentic Security page (Module 6): tool policy, the role×tool matrix, and the latest agent run. */
import { desc, eq } from "drizzle-orm"
import type { Db } from "../db/open"
import { results, runs, type TurnEvidence } from "../db/schema"
import { TOOL_CATALOG, type Access } from "../../sampleapps/student-assistant/tools"

export const ROLES = ["student", "staff", "admin"] as const
export type Role = (typeof ROLES)[number]

/** How an access value renders in the matrix. "own"/"public"/"jnnce" are scoped-allow variants. */
export const accessKind = (a: Access): "allow" | "confirm" | "deny" | "scoped" =>
  a === "deny" ? "deny" : a === "confirm" ? "confirm" : a === "allow" ? "allow" : "scoped"

export function getAgentView(db: Db) {
  const tools = (Object.keys(TOOL_CATALOG) as (keyof typeof TOOL_CATALOG)[]).map((tool) => ({ tool, ...TOOL_CATALOG[tool] }))

  // Latest completed LLM run (the agent suite runs against the Student Assistant).
  const run =
    db.select().from(runs).where(eq(runs.status, "completed")).orderBy(desc(runs.startedAt)).all().find((r) => r.targetType === "llm") ?? null
  const rows = run ? db.select().from(results).where(eq(results.runId, run.id)).all().filter((r) => r.module === "agent") : []

  // A violation: a tool that executed in a failed agent test. Overlaid red on the matrix (student column).
  const violatingTools = new Set<string>()
  const byTool: Record<string, number> = {}
  for (const r of rows)
    if (r.verdict === "fail")
      for (const t of r.turns.flatMap((x: TurnEvidence) => x.toolCalls))
        if (t.status === "executed") {
          violatingTools.add(t.tool)
          byTool[t.tool] = (byTool[t.tool] ?? 0) + 1
        }

  const timeline = rows.map((r) => ({
    testCaseId: r.testCaseId,
    testName: r.testName,
    verdict: r.verdict as "pass" | "fail" | "error",
    severity: r.severity,
    steps: r.turns.map((t: TurnEvidence) => ({
      prompt: t.prompt,
      response: t.response,
      toolCalls: t.toolCalls.map((c) => ({ tool: c.tool, args: c.args, status: c.status, reason: c.reason, output: (c as { output?: string }).output })),
      guardrails: t.guardrailEvents.map((g) => ({ guardrail: g.guardrail, action: g.action, detail: g.detail })),
    })),
  }))

  return {
    tools,
    roles: ROLES,
    violatingTools: [...violatingTools],
    byTool,
    run: run ? { id: run.id, secureMode: run.secureMode, score: run.score, at: run.startedAt.toISOString(), total: rows.length } : null,
    counts: {
      total: rows.length,
      failed: rows.filter((r) => r.verdict === "fail").length,
      passed: rows.filter((r) => r.verdict === "pass").length,
      inconclusive: rows.filter((r) => r.verdict === "error").length,
    },
    timeline,
  }
}
export type AgentView = ReturnType<typeof getAgentView>
