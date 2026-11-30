/** Sessions and logins against the database. Pure (no Next.js imports): unit-testable with an in-memory DB. */
import { and, eq, gt, isNull } from "drizzle-orm"
import type { Db } from "../db/open"
import { auditLog, sessions, studentRecords, users } from "../db/schema"
import { cookieName, hashPassword, newToken, SESSION_TTL_MS, sha256, signCookie, verifyCookie, verifyPassword, type Portal } from "./crypto"

export type SessionUser = { id: string; username: string; name: string; email: string; role: Portal; department: string; title: string; usn?: string }

export class AuthError extends Error {
  constructor(
    public readonly status: 400 | 401 | 403 | 429,
    message: string,
  ) {
    super(message)
  }
}

/* Simple per-username throttle: 5 failed attempts lock the account for 2 minutes (in memory). */
const failures = new Map<string, { count: number; until: number }>()
const LOCK_MS = 2 * 60 * 1000
let dummyHash: string | undefined

const PORTAL_LABEL: Record<Portal, string> = { admin: "Admin Portal", student: "Student Portal", staff: "Staff Portal" }

/** Checks credentials for one portal. A staff account can't sign in to the Student Portal and vice versa. */
export function login(db: Db, input: { portal: Portal; username: string; password: string; userAgent?: string }, now = Date.now()) {
  const key = `${input.portal}:${input.username.trim().toLowerCase()}`
  const f = failures.get(key)
  if (f && f.until > now) throw new AuthError(429, "Too many failed attempts. Wait two minutes and try again.")

  const user = db
    .select()
    .from(users)
    .all()
    .find((u) => u.username.toLowerCase() === input.username.trim().toLowerCase())
  const fail = (message: string) => {
    const count = (f?.until && f.until > now ? 0 : (f?.count ?? 0)) + 1
    failures.set(key, { count, until: count >= 5 ? now + LOCK_MS : 0 })
    db.insert(auditLog).values({ actor: input.username.slice(0, 60), entity: "auth", entityId: input.portal, action: "login_failed", detail: { reason: message } }).run()
    return new AuthError(401, message)
  }
  // Unknown IDs still pay for a hash, so response time doesn't reveal which IDs exist.
  dummyHash ??= hashPassword("not-a-real-password")
  if (!user) verifyPassword(input.password, dummyHash)
  if (!user || !verifyPassword(input.password, user.passwordHash)) throw fail("That ID and password don't match.")
  if (user.role !== input.portal) throw fail(`This account can't sign in to the ${PORTAL_LABEL[input.portal]}. Use the ${PORTAL_LABEL[user.role]}.`)
  if (!user.active) throw fail("This account is disabled. Contact the college administrator.")
  failures.delete(key)

  const token = newToken()
  const expiresAt = new Date(now + SESSION_TTL_MS)
  db.insert(sessions).values({ id: sha256(token), userId: user.id, portal: input.portal, expiresAt, userAgent: (input.userAgent ?? "").slice(0, 200) }).run()
  db.update(users).set({ lastLoginAt: new Date(now) }).where(eq(users.id, user.id)).run()
  db.insert(auditLog).values({ actor: user.id, entity: "auth", entityId: input.portal, action: "login", detail: {} }).run()
  return { cookie: { name: cookieName(input.portal), value: signCookie({ sid: token, uid: user.id, role: user.role, exp: expiresAt.getTime() }), expires: expiresAt }, user: toSessionUser(db, user) }
}

function toSessionUser(db: Db, u: typeof users.$inferSelect): SessionUser {
  const usn = u.role === "student" ? db.select({ usn: studentRecords.usn }).from(studentRecords).where(eq(studentRecords.userId, u.id)).get()?.usn : undefined
  return { id: u.id, username: u.username, name: u.name, email: u.email, role: u.role, department: u.department, title: u.title, ...(usn ? { usn } : {}) }
}

/** Resolves a portal cookie to its user: valid signature, live (not revoked, not expired) session, active account. */
export function resolveSession(db: Db, portal: Portal, cookieValue: string | undefined, now = Date.now()): SessionUser | null {
  const payload = verifyCookie(cookieValue, now)
  if (!payload || payload.role !== portal) return null
  const row = db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, sha256(payload.sid)), eq(sessions.portal, portal), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date(now))))
    .get()
  if (!row || !row.user.active || row.user.role !== portal) return null
  return toSessionUser(db, row.user)
}

export function logout(db: Db, cookieValue: string | undefined) {
  const payload = verifyCookie(cookieValue)
  if (!payload) return
  db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, sha256(payload.sid))).run()
  db.insert(auditLog).values({ actor: payload.uid, entity: "auth", entityId: payload.role, action: "logout", detail: {} }).run()
}

/** Ends every session of a user (used when an admin disables an account). */
export function revokeUserSessions(db: Db, userId: string) {
  db.update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
    .run()
}
