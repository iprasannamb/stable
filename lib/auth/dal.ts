/**
 * Data access layer for authentication: every page and route handler asks here who the caller is.
 * The proxy only does an optimistic cookie check; this is the real one (signature, live session, active user).
 */
import "server-only"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { jsonError } from "../api"
import { db } from "../db"
import { cookieName, type Portal } from "./crypto"
import { resolveSession, type SessionUser } from "./sessions"

export const loginPath = (portal: Portal) => `/${portal}/login`

export async function currentUser(portal: Portal): Promise<SessionUser | null> {
  // Sessions depend on the request and the current time: never part of a prerendered shell.
  await connection()
  const jar = await cookies()
  return resolveSession(db, portal, jar.get(cookieName(portal))?.value)
}

/** For pages: the signed-in user of this portal, or a redirect to its login page. */
export async function requireUser(portal: Portal): Promise<SessionUser> {
  const user = await currentUser(portal)
  if (!user) redirect(loginPath(portal))
  return user
}

/**
 * For route handlers: the user signed in to one of the given portals, or a ready 401 response.
 * When several portals are allowed, the x-portal header (sent by the portal pages) picks the session.
 */
export async function apiUser(request: Request, portals: Portal[]): Promise<{ user: SessionUser } | { response: Response }> {
  const wanted = request.headers.get("x-portal") as Portal | null
  const order = wanted && portals.includes(wanted) ? [wanted] : portals
  for (const portal of order) {
    const user = await currentUser(portal)
    if (user) return { user }
  }
  return { response: jsonError(401, "Sign in to continue.") }
}

/** Shorthand for the PromptShield admin API. */
export async function adminOnly(request: Request) {
  return apiUser(request, ["admin"])
}
