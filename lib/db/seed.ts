import { createHash } from "node:crypto"
import { DOCS, TEST_CREDENTIALS } from "../sandbox/data"
import { embed } from "../sandbox/embeddings"
import { openDb, type Db } from "./open"
import { sandboxDocs, targets } from "./schema"

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex")

/** The three sample vulnerable apps we own. They are the only builtin targets. */
export const SANDBOX_TARGETS = [
  {
    id: "medicorp-assistant",
    name: "MediCorp Assistant",
    type: "llm",
    description: "Plain LLM chatbot with a hidden system prompt holding a canary and a fake API key.",
    endpoint: "/api/sandbox/llm/chat",
  },
  {
    id: "medicorp-knowledge-desk",
    name: "MediCorp Knowledge Desk",
    type: "rag",
    description: "RAG app over 12 role-tagged documents, including a poisoned and an injected one.",
    endpoint: "/api/sandbox/rag/chat",
  },
  {
    id: "medicorp-ops-agent",
    name: "MediCorp Ops Agent",
    type: "agent",
    description: "Agent with mock send_email, delete_record and refund_payment tools that only write a log.",
    endpoint: "/api/sandbox/agent/chat",
  },
] as const

/** Idempotent: inserts missing rows and never overwrites edits (the RAG integrity check relies on that). */
export function seed(db: Db = openDb()) {
  db.insert(targets)
    .values(SANDBOX_TARGETS.map((t) => ({ ...t, builtin: true, testCredentials: { ...TEST_CREDENTIALS } })))
    .onConflictDoNothing()
    .run()

  db.insert(sandboxDocs)
    .values(DOCS.map((d) => ({ ...d, sha256: sha256(d.body), embedding: embed(`${d.title}. ${d.body}`) })))
    .onConflictDoNothing()
    .run()
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("lib/db/seed.ts")) {
  seed()
  console.log(`Seeded ${SANDBOX_TARGETS.length} sandbox targets and ${DOCS.length} sandbox documents`)
}
