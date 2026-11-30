import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { ROLES } from "@/lib/db/schema"
import { confirmToolCall } from "@/lib/sandbox/tools"
import { errorResponse } from "@/lib/targets/http"
import { getTargetRow } from "@/lib/targets/service"

const schema = z.object({ toolCallId: z.number().int().positive(), userRole: z.enum(ROLES) })

/**
 * Approves a held destructive tool call on the built-in JNNCE Student Assistant. The role's test credential is attached here,
 * server-side, so it never reaches the browser.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/targets/[id]/confirm">) {
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  try {
    const target = getTargetRow(db, (await ctx.params).id)
    if (!target.builtin || target.type !== "llm") return jsonError(400, "Confirmation is only available for the JNNCE Student Assistant sample app.")
    const result = confirmToolCall(db, {
      id: body.data.toolCallId,
      userRole: body.data.userRole,
      testCredential: target.testCredentials[body.data.userRole],
    })
    return result.ok ? Response.json(result.call) : jsonError(409, result.error)
  } catch (e) {
    return errorResponse(e, "targets:confirm")
  }
}
