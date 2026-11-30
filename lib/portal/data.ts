/** Read models for the Student and Staff portals. Server-only; callers pass the signed-in user. */
import { and, desc, eq } from "drizzle-orm"
import type { Db } from "../db/open"
import { kbDocuments, studentRecords, targets, users } from "../db/schema"
import type { SessionUser } from "../auth/sessions"

/** The production guardrail setting of each app, chosen by the admin (Settings). */
export function portalGuardrails(db: Db) {
  const mode = (id: string) => db.select({ on: targets.secureModeDefault }).from(targets).where(eq(targets.id, id)).get()?.on ?? false
  return { assistant: mode("jnnce-assistant"), knowledge: mode("jnnce-knowledge-portal") }
}

export function studentRecord(db: Db, user: SessionUser) {
  return user.usn ? (db.select().from(studentRecords).where(eq(studentRecords.usn, user.usn)).get() ?? null) : null
}

export function latestNotices(db: Db, limit = 5) {
  return db
    .select({ id: kbDocuments.id, title: kbDocuments.title, department: kbDocuments.department })
    .from(kbDocuments)
    .where(and(eq(kbDocuments.category, "notice"), eq(kbDocuments.access, "public")))
    .orderBy(desc(kbDocuments.createdAt))
    .limit(limit)
    .all()
}

/** Department roll-up for staff: students per semester and how many are below the 85% attendance rule. */
export function departmentStudents(db: Db, department: string) {
  const rows = db
    .select({ semester: studentRecords.semester, attendance: studentRecords.attendance, cgpa: studentRecords.cgpa })
    .from(studentRecords)
    .innerJoin(users, eq(studentRecords.userId, users.id))
    .where(eq(users.department, department))
    .all()
  const bySem = [1, 3, 5, 7].map((s) => ({ semester: s, count: rows.filter((r) => r.semester === s).length, atRisk: rows.filter((r) => r.semester === s && r.attendance < 85).length }))
  const avgCgpa = rows.length ? Math.round((rows.reduce((a, r) => a + r.cgpa, 0) / rows.length) * 10) / 10 : null
  return { total: rows.length, atRisk: rows.filter((r) => r.attendance < 85).length, avgCgpa, bySem }
}
