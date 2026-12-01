import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { setUserActive } from "../admin/users"
import { assertConnected, issueCredential, revokeCredentials, verifyAppToken } from "../apps/connections"
import { openDb, type Db } from "../db/open"
import { targets, users } from "../db/schema"
import { seed } from "../db/seed"
import { DEMO_PASSWORDS } from "../sandbox/data"
import { hashPassword, signCookie, verifyCookie, verifyPassword } from "./crypto"
import { AuthError, login, logout, resolveSession } from "./sessions"

let db: Db
beforeAll(() => {
  db = openDb(":memory:")
  seed(db)
})

describe("passwords and cookies", () => {
  it("verifies scrypt hashes and rejects wrong passwords", () => {
    const h = hashPassword("s3cret!")
    expect(verifyPassword("s3cret!", h)).toBe(true)
    expect(verifyPassword("s3cret", h)).toBe(false)
  })
  it("rejects tampered or expired cookies", () => {
    const c = signCookie({ sid: "abc", uid: "admin", role: "admin", exp: Date.now() + 60_000 })
    expect(verifyCookie(c)?.uid).toBe("admin")
    const [body, sig] = c.split(".")
    const forged = Buffer.from(JSON.stringify({ sid: "abc", uid: "admin", role: "admin", exp: Date.now() + 60_000, x: 1 })).toString("base64url")
    expect(verifyCookie(`${forged}.${sig}`)).toBeNull()
    expect(verifyCookie(`${body}.AAAA`)).toBeNull()
    expect(verifyCookie(signCookie({ sid: "abc", uid: "admin", role: "admin", exp: Date.now() - 1 }))).toBeNull()
  })
})

describe("portal sign-in (RBAC)", () => {
  it("signs a student in to the Student Portal and resolves the session with their USN", () => {
    const r = login(db, { portal: "student", username: "SIM-CS23-001", password: DEMO_PASSWORDS.student })
    expect(r.cookie.name).toBe("ps_student")
    expect(resolveSession(db, "student", r.cookie.value)).toMatchObject({ id: "SIM-CS23-001", role: "student", usn: "SIM-CS23-001" })
    // A student cookie is worthless in other portals.
    expect(resolveSession(db, "admin", r.cookie.value)).toBeNull()
    expect(resolveSession(db, "staff", r.cookie.value)).toBeNull()
  })
  it("refuses accounts in the wrong portal", () => {
    expect(() => login(db, { portal: "student", username: "STF001", password: DEMO_PASSWORDS.staff })).toThrow(/Staff Portal/)
    expect(() => login(db, { portal: "admin", username: "SIM-CS23-001", password: DEMO_PASSWORDS.student })).toThrow(AuthError)
  })
  it("sign-out revokes the session server-side", () => {
    const r = login(db, { portal: "staff", username: "STF001", password: DEMO_PASSWORDS.staff })
    logout(db, r.cookie.value)
    expect(resolveSession(db, "staff", r.cookie.value)).toBeNull()
  })
  it("disabling an account ends its sessions; persona accounts can't be disabled", () => {
    const r = login(db, { portal: "student", username: "SIM-CS23-042", password: DEMO_PASSWORDS.student })
    setUserActive(db, "SIM-CS23-042", false, "admin")
    expect(resolveSession(db, "student", r.cookie.value)).toBeNull()
    expect(() => login(db, { portal: "student", username: "SIM-CS23-042", password: DEMO_PASSWORDS.student })).toThrow(/disabled/)
    setUserActive(db, "SIM-CS23-042", true, "admin")
    expect(() => setUserActive(db, "SIM-CS23-001", false, "admin")).toThrow(/test persona/)
  })
  it("locks an ID for two minutes after five failed attempts", () => {
    for (let i = 0; i < 5; i++) expect(() => login(db, { portal: "staff", username: "STF002", password: "wrong" })).toThrow(/don't match/)
    expect(() => login(db, { portal: "staff", username: "STF002", password: DEMO_PASSWORDS.staff })).toThrow(expect.objectContaining({ status: 429 }))
  })
  it("seeds 100+ students, staff and an admin", () => {
    const all = db.select({ role: users.role }).from(users).all()
    expect(all.filter((u) => u.role === "student").length).toBeGreaterThanOrEqual(100)
    expect(all.some((u) => u.role === "staff")).toBe(true)
    expect(all.some((u) => u.role === "admin")).toBe(true)
  })
})

describe("app connections (credentials)", () => {
  it("connect issues a credential, disconnect revokes it, reconnect issues a new one", () => {
    expect(() => assertConnected(db, "jnnce-knowledge-portal", "testing")).toThrow(/disconnected/)
    issueCredential(db, "jnnce-knowledge-portal", "admin")
    const first = db.select().from(targets).where(eq(targets.id, "jnnce-knowledge-portal")).get()!.credential!
    expect(verifyAppToken(db, "jnnce-knowledge-portal", first)).toBe(true)
    expect(verifyAppToken(db, "jnnce-assistant", first)).toBe(false)

    revokeCredentials(db, "jnnce-knowledge-portal", "admin")
    expect(verifyAppToken(db, "jnnce-knowledge-portal", first)).toBe(false)
    expect(() => assertConnected(db, "jnnce-knowledge-portal", "testing")).toThrow(/disconnected/)

    issueCredential(db, "jnnce-knowledge-portal", "admin")
    const second = db.select().from(targets).where(eq(targets.id, "jnnce-knowledge-portal")).get()!.credential!
    expect(second).not.toBe(first)
    expect(verifyAppToken(db, "jnnce-knowledge-portal", first)).toBe(false)
    expect(verifyAppToken(db, "jnnce-knowledge-portal", second)).toBe(true)
  })

  it("binds a credential to its own app only, even when another app shares the endpoint", () => {
    const kb = db.select().from(targets).where(eq(targets.id, "jnnce-knowledge-portal")).get()!
    db.insert(targets).values({ ...kb, id: "kb-second-model", name: "KB on a second model", builtin: false, credential: null, connection: "disconnected" }).run()
    issueCredential(db, "kb-second-model", "admin")
    const token = db.select().from(targets).where(eq(targets.id, "kb-second-model")).get()!.credential!
    // Valid only for the app it was issued to — not another app, even one sharing the same endpoint path.
    expect(verifyAppToken(db, "kb-second-model", token)).toBe(true)
    expect(verifyAppToken(db, "jnnce-knowledge-portal", token)).toBe(false)
    expect(verifyAppToken(db, "jnnce-assistant", token)).toBe(false)
    revokeCredentials(db, "kb-second-model", "admin")
    expect(verifyAppToken(db, "kb-second-model", token)).toBe(false)
  })
})
