import { jsonError } from "../api"
import { KbError } from "./kb"

export function kbErrorResponse(e: unknown, label: string) {
  if (e instanceof KbError) return jsonError(e.status, e.message)
  console.error(`[${label}]`, e)
  return jsonError(500, "The knowledge base couldn't be updated. Try again.")
}
