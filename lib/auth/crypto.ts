/**
 * Password hashing and signed session cookies. Node-only, no Next.js imports, so the proxy, route handlers,
 * the seed script and unit tests share it.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { Role } from "../db/schema"

/* ---------- Passwords: scrypt with a per-user salt ---------- */

// Work factor is stored in each hash. Unit tests seed 143 accounts per database, so they use a cheap factor.
const N = process.env.VITEST ? 1024 : 16384
export function hashPassword(password: string, salt = randomBytes(16)): string {
  const key = scryptSync(password, salt, 32, { N, r: 8, p: 1 })
  return `scrypt$${N}$${salt.toString("base64url")}$${key.toString("base64url")}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, n, salt, key] = stored.split("$")
  if (scheme !== "scrypt" || !salt || !key) return false
  const expected = Buffer.from(key, "base64url")
  const actual = scryptSync(password, Buffer.from(salt, "base64url"), expected.length, { N: Number(n), r: 8, p: 1 })
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/* ---------- Session cookies: one per portal, HMAC-signed payload ---------- */

export const PORTALS = ["admin", "student", "staff"] as const satisfies readonly Role[]
export type Portal = (typeof PORTALS)[number]
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000
export const cookieName = (portal: Portal) => `ps_${portal}`

/** Signing secret: SESSION_SECRET, or a random one generated once and kept in the data folder. */
let secret: Buffer | undefined
export function sessionSecret(): Buffer {
  if (secret) return secret
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) return (secret = Buffer.from(process.env.SESSION_SECRET))
  const file = join(dirname(process.env.DATABASE_URL ?? "./data/promptshield.db"), ".session-secret")
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, randomBytes(48).toString("base64url"), { mode: 0o600 })
  }
  return (secret = Buffer.from(readFileSync(file, "utf8").trim()))
}

export type CookiePayload = { sid: string; uid: string; role: Role; exp: number }

export function signCookie(payload: CookiePayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url")
  const sig = createHmac("sha256", sessionSecret()).update(body).digest("base64url")
  return `${body}.${sig}`
}

/** Verifies the signature and expiry. The session row is checked separately (revocation) by the data access layer. */
export function verifyCookie(value: string | undefined, now = Date.now()): CookiePayload | null {
  if (!value) return null
  const [body, sig] = value.split(".")
  if (!body || !sig) return null
  const expected = createHmac("sha256", sessionSecret()).update(body).digest()
  const given = Buffer.from(sig, "base64url")
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as CookiePayload
    return typeof p.sid === "string" && typeof p.uid === "string" && p.exp > now ? p : null
  } catch {
    return null
  }
}

export const newToken = (bytes = 32) => randomBytes(bytes).toString("base64url")
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex")

/** Encrypts integration credentials at rest using the durable session secret as the key-encryption root. */
export function encryptSecret(value: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", secretEncryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  return `v1:${iv.toString("base64url")}:${cipher.getAuthTag().toString("base64url")}:${ciphertext.toString("base64url")}`
}

export function decryptSecret(value: string): string {
  const [version, iv, tag, ciphertext] = value.split(":")
  if (version !== "v1" || !iv || !tag || !ciphertext) throw new Error("Stored secret has an unsupported format.")
  const decipher = createDecipheriv("aes-256-gcm", secretEncryptionKey(), Buffer.from(iv, "base64url"))
  decipher.setAuthTag(Buffer.from(tag, "base64url"))
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8")
}

function secretEncryptionKey() {
  return createHash("sha256").update("promptshield:integration-secret:v1:").update(sessionSecret()).digest()
}
