import { jsonError } from "../api"
import { db } from "../db"
import { env } from "../env"
import { LLMUnavailableError } from "../llm/core"
import { ConnectorError } from "../scanner/connector"
import { TargetError, type ServiceContext } from "./service"

/** Service context for a request: the app's own origin resolves relative sandbox endpoints. */
export const contextFor = (request: Request): ServiceContext => ({
  db,
  allowedHosts: env().ALLOWED_TARGET_HOSTS,
  baseUrl: new URL(request.url).origin,
  actor: "dashboard",
})

/** Maps known errors to friendly responses; anything else is logged and hidden. */
export function errorResponse(e: unknown, label: string) {
  if (e instanceof TargetError) return jsonError(e.status, e.message)
  if (e instanceof ConnectorError) return jsonError(e.code === "not_allowed" ? 403 : 502, e.message)
  if (e instanceof LLMUnavailableError) return jsonError(503, e.message)
  console.error(`[${label}]`, e)
  return jsonError(500, "Something went wrong on our side. Try again.")
}
