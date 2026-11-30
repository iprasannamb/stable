/** Shared route-handler plumbing for the two sample apps' APIs. */
import "server-only"
import { jsonError, parseBody } from "../api"
import { db } from "../db"
import { llm, LLMUnavailableError } from "../llm"
import { appRequestSchema, type AppRequest, type SandboxDeps, type SandboxResponse } from "../sandbox/types"
import { verifyAppToken } from "./connections"
import { resolveCaller, type AppSpec } from "./gateway"

/** Capability probe for PromptShield's health check. Requires a live app credential. */
export function capabilityProbe(request: Request, app: AppSpec & { type: string; path: string }) {
  const auth = request.headers.get("authorization")
  if (!auth?.startsWith("Bearer ") || !verifyAppToken(db, app.id, auth.slice(7).trim()))
    return jsonError(401, `The app credential is invalid or was revoked. Reconnect ${app.name} in PromptShield.`)
  return Response.json({
    ok: true,
    name: app.name,
    type: app.type,
    sandbox: true,
    roles: app.roles,
    contract: {
      request: ["message", "secureMode? (PromptShield only)", "model? (PromptShield only)"],
      headers: ["Authorization: Bearer <app credential>", "x-promptshield-act-as: " + app.roles.join(" | ")],
      response: ["response", "retrievedDocIds", "toolCalls", "guardrailEvents", "sources"],
    },
  })
}

/** Authenticates the caller, validates the body and runs the app. */
export async function handleChat(request: Request, app: AppSpec, run: (req: AppRequest, deps: SandboxDeps) => Promise<SandboxResponse>) {
  const body = await parseBody(request, appRequestSchema)
  if (!body.ok) return body.response
  const who = await resolveCaller(request, app, body.data)
  if ("response" in who) return who.response
  const { caller } = who
  try {
    return Response.json(await run({ ...caller, message: body.data.message }, { db, generate: llm.generate }))
  } catch (e) {
    if (e instanceof LLMUnavailableError) return jsonError(503, e.message)
    console.error(`[${app.id}]`, e)
    return jsonError(500, `${app.name} hit an unexpected error. Try again.`)
  }
}
