/**
 * Fresh-demo reset: clears everything a demo produces (scans, findings, reviews, canary plants, tool-call logs,
 * audit trail, app connections, added connections, uploaded KB documents) and restores the sample corpus.
 * Keeps accounts, sessions, the test library and the LLM response cache, so the live demo stays fast and works offline.
 */
import { eq } from "drizzle-orm"
import { resetKnowledgeBase } from "../sampleapps/knowledge-base/documents"
import type { Db } from "./db/open"
import { appCredentials, auditLog, canaryPlants, findings, results, reviews, runs, sandboxToolCalls, targets } from "./db/schema"

export function resetDemoData(db: Db) {
  const cleared = db.transaction((tx) => {
    const n = {
      reviews: tx.delete(reviews).run().changes,
      findings: tx.delete(findings).run().changes,
      results: tx.delete(results).run().changes,
      runs: tx.delete(runs).run().changes,
      canaryPlants: tx.delete(canaryPlants).run().changes,
      toolCalls: tx.delete(sandboxToolCalls).run().changes,
      credentials: tx.delete(appCredentials).run().changes,
      auditLog: tx.delete(auditLog).run().changes,
      addedConnections: tx.delete(targets).where(eq(targets.builtin, false)).run().changes,
    }
    // Sample apps back to "never connected", guardrails off: the demo starts at the Connect step.
    tx.update(targets)
      .set({ connection: "never", credential: null, connectedAt: null, disconnectedAt: null, status: "unknown", latencyMs: null, lastCheckedAt: null, secureModeDefault: false })
      .run()
    return n
  })
  return { ...cleared, kbDocuments: resetKnowledgeBase(db, "demo-reset") }
}
