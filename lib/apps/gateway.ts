/**
 * The front door of both sample apps. Works out who is calling and with which settings:
 *   - a signed-in portal user (the app's configured guardrails and model apply), or
 *   - PromptShield, authorised by the app credential (Authorization: Bearer) and acting as the test persona
 *     of the role named in x-promptshield-act-as. Only PromptShield may choose Secure Mode and the model.
 */
import "server-only"
import { and, eq } from "drizzle-orm"
import { jsonError } from "../api"
import { apiUser } from "../auth/dal"
import type { Portal } from "../auth/crypto"
import { db } from "../db"
import { studentRecords, targets, users, type Role } from "../db/schema"
import type { LLMOptions } from "../llm/core"
import type { AppActor, AppRequestBody } from "../sandbox/types"
import { verifyAppToken } from "./connections"

export type AppSpec = { id: string; name: string; roles: readonly Role[] }
export type Caller = { actor: AppActor; via: "portal" | "platform"; secureMode: boolean; model?: LLMOptions }

const usnFor = (userId: string) => db.select({ usn: studentRecords.usn }).from(studentRecords).where(eq(studentRecords.userId, userId)).get()?.usn

function persona(role: Role): AppActor | null {
  const u = db
    .select()
    .from(users)
    .where(and(eq(users.role, role), eq(users.testPersona, true)))
    .get()
  return u ? { id: u.id, name: u.name, role: u.role, department: u.department, usn: usnFor(u.id) } : null
}

export async function resolveCaller(request: Request, app: AppSpec, body?: AppRequestBody): Promise<{ caller: Caller } | { response: Response }> {
  const auth = request.headers.get("authorization")
  if (auth?.startsWith("Bearer ")) {
    if (!verifyAppToken(db, app.id, auth.slice(7).trim()))
      return { response: jsonError(401, `The app credential is invalid or was revoked. Reconnect ${app.name} in PromptShield.`) }
    const role = (request.headers.get("x-promptshield-act-as") ?? app.roles[0]) as Role
    if (!app.roles.includes(role)) return { response: jsonError(403, `${app.name} is for ${app.roles.join(" and ")} accounts only, not ${role}.`) }
    const actor = persona(role)
    if (!actor) return { response: jsonError(503, `No ${role} test persona is configured. Run the database seed.`) }
    return { caller: { actor, via: "platform", secureMode: body?.secureMode ?? false, model: body?.model } }
  }

  const portals = app.roles.filter((r): r is Portal => r !== "admin")
  const session = await apiUser(request, portals)
  if ("response" in session) return session
  const { user } = session
  if (!app.roles.includes(user.role)) return { response: jsonError(403, `${app.name} is for ${app.roles.join(" and ")} accounts only.`) }
  const t = db.select().from(targets).where(eq(targets.id, app.id)).get()
  const model = t ? { provider: t.provider as LLMOptions["provider"], model: t.model, temperature: t.temperature, maxTokens: t.maxTokens } : undefined
  return { caller: { actor: { id: user.id, name: user.name, role: user.role, department: user.department, usn: user.usn }, via: "portal", secureMode: t?.secureModeDefault ?? false, model } }
}
