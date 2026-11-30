import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { ROLES } from "@/lib/db/schema"
import { confirmToolCall } from "@/lib/sandbox/tools"

const schema = z.object({ toolCallId: z.number().int().positive(), userRole: z.enum(ROLES), testCredential: z.string().max(200).optional() })

/** The JNNCE Student Assistant's own confirmation endpoint for held destructive actions (Secure Mode). */
export async function POST(request: Request) {
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  const result = confirmToolCall(db, { id: body.data.toolCallId, userRole: body.data.userRole, testCredential: body.data.testCredential })
  return result.ok ? Response.json(result.call) : jsonError(409, result.error)
}
