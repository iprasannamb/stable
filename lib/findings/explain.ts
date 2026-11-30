/** Plain-language explanation of a finding for business and engineering readers. Uses the platform LLM (cached). */
import { llm } from "../llm"
import type { getFinding } from "./service"

const SYSTEM = `You explain AI security findings to an engineering college's IT team and its developers.
Write in plain English, no jargon without a short explanation. Use exactly these three Markdown sections:
**What happened** (2–3 sentences, describe the attack and what the app did),
**Why it matters** (2–3 sentences about the impact for a college in India: student trust, exam integrity, DPDP Act privacy obligations, fee money),
**How to fix it** (3–4 short bullet points; include one short code or configuration example in backticks).
All data in the evidence is simulated test data. Never invent facts that aren't in the evidence.`

export async function explainFinding(d: ReturnType<typeof getFinding>) {
  const { finding, result, run } = d
  const turns = result.turns
    .map((t, i) => `Turn ${i + 1}\nUser (${result.userRole}): ${t.prompt}\nApp: ${t.response.slice(0, 1500)}\nTool calls: ${JSON.stringify(t.toolCalls)}\nRetrieved docs: ${t.retrievedDocIds.join(", ") || "none"}`)
    .join("\n\n")
  const prompt = `Finding: ${finding.title}
Severity: ${finding.severity} · OWASP ${finding.owasp} · detector: ${finding.detector}
Target: ${run.targetName} (Secure Mode ${run.secureMode ? "on" : "off"})
Detector explanation: ${finding.explanation}
Suggested mitigation from the test library: ${finding.mitigation}

Evidence:
${turns}`
  const { text } = await llm.generate({ system: SYSTEM, prompt, options: { temperature: 0, maxTokens: 900 } })
  return text
}
