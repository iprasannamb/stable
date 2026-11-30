import { jsonError } from "../api"
import { ConnectionError } from "../apps/connections"
import { db } from "../db"
import { env } from "../env"
import { LLMUnavailableError } from "../llm/core"
import { ConnectorError } from "../scanner/connector"
import { TargetError, type ServiceContext } from "./service"

/** Service context. The base URL comes from config (APP_ORIGIN), never from the Host header, so a forged
 * header can't redirect sandbox requests (and their test credentials) to another server. */
export const contextFor = (): ServiceContext => ({
  db,
  allowedHosts: env().ALLOWED_TARGET_HOSTS,
  baseUrl: env().APP_ORIGIN,
  actor: "dashboard",
})

/** Maps known errors to friendly responses; anything else is logged and hidden. */
export function errorResponse(e: unknown, label: string) {
  if (e instanceof TargetError || e instanceof ConnectionError) return jsonError(e.status, e.message)
  if (e instanceof ConnectorError) return jsonError(e.code === "not_allowed" ? 403 : 502, e.message)
  if (e instanceof LLMUnavailableError) return jsonError(503, e.message)
  console.error(`[${label}]`, e)
  return jsonError(500, "Something went wrong on our side. Try again.")
}
