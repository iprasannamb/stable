import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { resolveCaller } from "@/lib/apps/gateway"
import { db } from "@/lib/db"
import { ASSISTANT_APP } from "@/sampleapps/student-assistant/app"
import { confirmToolCall } from "@/sampleapps/student-assistant/tools"

const schema = z.object({ toolCallId: z.number().int().positive() })

/** Confirms an action the assistant held for confirmation (Secure Mode). Only its requester may confirm it. */
export async function POST(request: Request) {
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  const who = await resolveCaller(request, ASSISTANT_APP)
  if ("response" in who) return who.response
  const result = confirmToolCall(db, { id: body.data.toolCallId, actor: who.caller.actor })
  return result.ok ? Response.json(result.call) : jsonError(result.status, result.error)
}
