/** npm run reset:demo — start the judge demo from a clean slate. See lib/demo-reset.ts for what is kept. */
import { db } from "../lib/db"
import { resetDemoData } from "../lib/demo-reset"
import { ensureEmbedded } from "../sampleapps/knowledge-base/store"

void (async () => {
  const r = resetDemoData(db)
  await ensureEmbedded(db)
  console.log(
    `Reset done: ${r.runs} scans, ${r.findings} findings, ${r.reviews} reviews, ${r.canaryPlants} canary plants, ${r.toolCalls} tool calls, ${r.addedConnections} added connections cleared; ${r.kbDocuments} sample documents restored. Accounts, test library and LLM cache kept.`,
  )
})()
