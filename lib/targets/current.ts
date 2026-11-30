import { cookies } from "next/headers"
import { eq } from "drizzle-orm"
import { db, schema } from "../db"
import { ACTIVE_TARGET_COOKIE } from "./active"

/** The target the user connected to (via the Connect button), or null if none yet. Server-only. */
export async function getConnectedTarget() {
  const id = (await cookies()).get(ACTIVE_TARGET_COOKIE)?.value
  const row = id ? db.select().from(schema.targets).where(eq(schema.targets.id, id)).get() : undefined
  // A revoked (disconnected) app is never shown as connected.
  return row && row.connection === "connected" ? row : null
}
