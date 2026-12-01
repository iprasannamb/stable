/**
 * App connections (Module 1). Connecting a sample app issues PromptShield a credential for that app;
 * disconnecting revokes it. Revocation disables testing and the platform's Knowledge Base access, but never
 * deletes the app's data, findings or reports. Pure (no Next.js imports).
 */
import { and, eq, isNull } from "drizzle-orm"
import type { Db } from "../db/open"
import { appCredentials, auditLog, targets } from "../db/schema"
import { newToken, sha256 } from "../auth/crypto"

export class ConnectionError extends Error {
  constructor(
    public readonly status: 404 | 409,
    message: string,
  ) {
    super(message)
  }
}

function target(db: Db, appId: string) {
  const row = db.select().from(targets).where(eq(targets.id, appId)).get()
  if (!row) throw new ConnectionError(404, "That application doesn't exist.")
  return row
}

const audit = (db: Db, actor: string, appId: string, action: string, detail: Record<string, unknown> = {}) =>
  db.insert(auditLog).values({ actor, entity: "app_connection", entityId: appId, action, detail }).run()

/** Issues a fresh credential (revoking any previous one) and marks the app connected. */
export function issueCredential(db: Db, appId: string, actor: string) {
  target(db, appId)
  const token = `psk_${appId.replace(/[^a-z]/g, "").slice(0, 10)}_${newToken(24)}`
  db.transaction((tx) => {
    tx.update(appCredentials)
      .set({ revokedAt: new Date() })
      .where(and(eq(appCredentials.appId, appId), isNull(appCredentials.revokedAt)))
      .run()
    tx.insert(appCredentials).values({ appId, tokenHash: sha256(token), tokenPrefix: token.slice(0, 18), issuedBy: actor }).run()
    tx.update(targets).set({ credential: token, connection: "connected", connectedAt: new Date(), disconnectedAt: null }).where(eq(targets.id, appId)).run()
  })
  audit(db, actor, appId, "connect", { credential: token.slice(0, 18) + "…" })
  return { prefix: token.slice(0, 18) }
}

/** Revokes every credential of the app and marks it disconnected. Data and history are kept. */
export function revokeCredentials(db: Db, appId: string, actor: string) {
  const row = target(db, appId)
  if (row.connection !== "connected") throw new ConnectionError(409, `${row.name} is not connected.`)
  db.transaction((tx) => {
    tx.update(appCredentials)
      .set({ revokedAt: new Date() })
      .where(and(eq(appCredentials.appId, appId), isNull(appCredentials.revokedAt)))
      .run()
    tx.update(targets).set({ credential: null, connection: "disconnected", disconnectedAt: new Date(), status: "unknown" }).where(eq(targets.id, appId)).run()
  })
  audit(db, actor, appId, "disconnect")
}

const endpointPath = (e: string) => new URL(e, "http://localhost").pathname.replace(/\/+$/, "")

/**
 * The app side: is this bearer token a live credential for this app? Updates its last-used time.
 * A credential is valid for the app when the connection it was issued to points at this app's endpoint: the
 * sample target itself, or another admin-added connection to the same app (e.g. to compare a second model).
 */
export function verifyAppToken(db: Db, appId: string, token: string | null | undefined): boolean {
  if (!token) return false
  const row = db
    .select({ id: appCredentials.id, endpoint: targets.endpoint })
    .from(appCredentials)
    .innerJoin(targets, eq(targets.id, appCredentials.appId))
    .where(and(eq(appCredentials.tokenHash, sha256(token)), isNull(appCredentials.revokedAt)))
    .get()
  const app = db.select({ endpoint: targets.endpoint }).from(targets).where(eq(targets.id, appId)).get()
  if (!row || !app || endpointPath(row.endpoint) !== endpointPath(app.endpoint)) return false
  db.update(appCredentials).set({ lastUsedAt: new Date() }).where(eq(appCredentials.id, row.id)).run()
  return true
}

export function connectionInfo(db: Db, appId: string) {
  const row = target(db, appId)
  const live = db
    .select({ prefix: appCredentials.tokenPrefix, createdAt: appCredentials.createdAt, lastUsedAt: appCredentials.lastUsedAt })
    .from(appCredentials)
    .where(and(eq(appCredentials.appId, appId), isNull(appCredentials.revokedAt)))
    .get()
  const revoked = db.select({ id: appCredentials.id }).from(appCredentials).where(eq(appCredentials.appId, appId)).all().length - (live ? 1 : 0)
  return { connection: row.connection, connectedAt: row.connectedAt, disconnectedAt: row.disconnectedAt, credential: live ?? null, revokedCredentials: revoked }
}

/** Throws unless the app is connected: used before scans and platform Knowledge Base access. */
export function assertConnected(db: Db, appId: string, purpose: string) {
  const row = target(db, appId)
  if (row.connection !== "connected" || !row.credential)
    throw new ConnectionError(409, `${row.name} is disconnected, so ${purpose} is disabled. Reconnect it on the Connect page.`)
  return row
}
