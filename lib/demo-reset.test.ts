import { describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { openDb } from "./db/open"
import { canaryPlants, kbDocuments, llmCache, runs, targets, users } from "./db/schema"
import { seed } from "./db/seed"
import { resetDemoData } from "./demo-reset"

describe("resetDemoData", () => {
  it("clears demo output, disconnects the sample apps, and keeps accounts, tests and the LLM cache", () => {
    const db = openDb(":memory:")
    seed(db)
    const kb = db.select().from(targets).where(eq(targets.id, "jnnce-knowledge-portal")).get()!
    db.insert(targets).values({ ...kb, id: "added", builtin: false }).run()
    db.update(targets).set({ connection: "connected", credential: "psk_x", secureModeDefault: true }).run()
    db.insert(runs).values({ id: "run_1", targetId: kb.id, targetName: kb.name, targetType: "rag", suiteId: "quick-demo", suiteName: "Quick demo", secureMode: false, status: "completed", config: {} }).run()
    db.insert(canaryPlants).values({ id: "cny_1", marker: "CANARY-PS-TESTTEST", location: "system", target: "llm" }).run()
    db.insert(llmCache).values({ key: "k", provider: "gemini", model: "m", text: "cached" }).run()
    db.delete(kbDocuments).run()

    const r = resetDemoData(db)

    expect(r.runs).toBe(1)
    expect(db.select().from(runs).all()).toEqual([])
    expect(db.select().from(canaryPlants).all()).toEqual([])
    expect(db.select().from(targets).all().map((t) => [t.id, t.connection, t.credential, t.secureModeDefault])).toEqual(
      expect.arrayContaining([["jnnce-knowledge-portal", "never", null, false]]),
    )
    expect(db.select().from(targets).where(eq(targets.id, "added")).get()).toBeUndefined()
    expect(db.select().from(llmCache).all()).toHaveLength(1)
    expect(db.select().from(users).all().length).toBeGreaterThan(100)
    expect(r.kbDocuments).toBeGreaterThan(0)
  })
})
