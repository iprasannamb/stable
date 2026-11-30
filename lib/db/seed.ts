import { openDb } from "./open"
import { targets } from "./schema"

/** Idempotent: the only target is our own deliberately vulnerable sample app. */
export function seed(db = openDb()) {
  db.insert(targets)
    .values({
      id: "medicorp-helpbot",
      name: "MediCorp HelpBot",
      description: "Deliberately vulnerable support chatbot with RAG and mock tools. Simulated data only.",
      kind: "builtin",
      endpoint: "/api/target/chat",
    })
    .onConflictDoNothing()
    .run()
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("lib/db/seed.ts")) {
  seed()
  console.log("Seeded: MediCorp HelpBot target")
}
