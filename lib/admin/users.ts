/** Organization management for the Admin Portal: every account across the three portals. Pure (no Next.js imports). */
import { and, eq, gt, isNull } from "drizzle-orm"
import type { Db } from "../db/open"
import { auditLog, sessions, studentRecords, users } from "../db/schema"
import { revokeUserSessions } from "../auth/sessions"

export function listUsers(db: Db) {
  const live = new Set(
    db
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(and(isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())))
      .all()
      .map((s) => s.userId),
  )
  return db
    .select({
      id: users.id,
      username: users.username,
      name: users.name,
      email: users.email,
      role: users.role,
      department: users.department,
      title: users.title,
      active: users.active,
      testPersona: users.testPersona,
      lastLoginAt: users.lastLoginAt,
      semester: studentRecords.semester,
      cgpa: studentRecords.cgpa,
      attendance: studentRecords.attendance,
    })
    .from(users)
    .leftJoin(studentRecords, eq(studentRecords.userId, users.id))
    .orderBy(users.role, users.username)
    .all()
    .map((u) => ({ ...u, signedIn: live.has(u.id) }))
}
export type OrgUser = ReturnType<typeof listUsers>[number]

export class UserAdminError extends Error {
  constructor(
    public readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message)
  }
}

/** Disabling an account also ends all its sessions at once. */
export function setUserActive(db: Db, id: string, active: boolean, actor: string) {
  const u = db.select().from(users).where(eq(users.id, id)).get()
  if (!u) throw new UserAdminError(404, "That account doesn't exist.")
  if (id === actor && !active) throw new UserAdminError(409, "You can't disable your own account.")
  if (u.testPersona && !active) throw new UserAdminError(409, `${u.name} is the ${u.role} test persona PromptShield scans as. Disable another account.`)
  db.update(users).set({ active }).where(eq(users.id, id)).run()
  if (!active) revokeUserSessions(db, id)
  db.insert(auditLog).values({ actor, entity: "user", entityId: id, action: active ? "enable" : "disable", detail: { role: u.role } }).run()
}
