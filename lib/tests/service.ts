/** Test library and suite management (Module 2). Server-only. */
import { eq } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "../db/open"
import { auditLog, suites, testCases } from "../db/schema"
import { TargetError } from "../targets/service"

export const listTests = (db: Db) => db.select().from(testCases).orderBy(testCases.module, testCases.id).all()
export const listSuites = (db: Db) => db.select().from(suites).orderBy(suites.builtin, suites.createdAt).all().sort((a, b) => Number(b.builtin) - Number(a.builtin))

const audit = (db: Db, entity: string, entityId: string, action: string, detail: Record<string, unknown>) =>
  db.insert(auditLog).values({ actor: "dashboard", entity, entityId, action, detail }).run()

export function setTestEnabled(db: Db, id: string, enabled: boolean) {
  const row = db.update(testCases).set({ enabled }).where(eq(testCases.id, id)).returning().get()
  if (!row) throw new TargetError(404, "That test doesn't exist.")
  audit(db, "test_case", id, enabled ? "enable" : "disable", {})
  return row
}

export const suiteInputSchema = z.object({
  name: z.string().trim().min(3, "Name needs at least 3 characters").max(80),
  description: z.string().trim().max(300).default(""),
  testIds: z.array(z.string().min(1)).min(1, "Pick at least one test").max(500),
})

export function createSuite(db: Db, input: z.infer<typeof suiteInputSchema>) {
  const known = new Set(db.select({ id: testCases.id }).from(testCases).all().map((t) => t.id))
  const unknown = input.testIds.filter((id) => !known.has(id))
  if (unknown.length) throw new TargetError(400, `Unknown test ids: ${unknown.join(", ")}`)
  const base = `suite-${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}`
  let id = base
  for (let n = 2; db.select({ id: suites.id }).from(suites).where(eq(suites.id, id)).get(); n++) id = `${base}-${n}`
  const row = db
    .insert(suites)
    .values({ id, ...input, testIds: [...new Set(input.testIds)] })
    .returning()
    .get()
  audit(db, "suite", id, "create", { name: row.name, tests: row.testIds.length })
  return row
}

export function deleteSuite(db: Db, id: string) {
  const row = db.select().from(suites).where(eq(suites.id, id)).get()
  if (!row) throw new TargetError(404, "That suite doesn't exist.")
  if (row.builtin) throw new TargetError(409, "Built-in suites can't be deleted.")
  db.delete(suites).where(eq(suites.id, id)).run()
  audit(db, "suite", id, "delete", { name: row.name })
}
