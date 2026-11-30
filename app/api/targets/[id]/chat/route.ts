import { z } from "zod"
import { parseBody } from "@/lib/api"
import { ROLES } from "@/lib/db/schema"
import { contextFor, errorResponse } from "@/lib/targets/http"
import { chatWithTarget } from "@/lib/targets/service"

const schema = z.object({
  userRole: z.enum(ROLES),
  message: z.string().trim().min(1, "Message is empty").max(4000),
  secureMode: z.boolean().default(false),
})

/** Sends one message to a target through the connector (allowlist, timeouts, retries, normalisation). */
export async function POST(request: Request, ctx: RouteContext<"/api/targets/[id]/chat">) {
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  try {
    return Response.json(await chatWithTarget(contextFor(request), (await ctx.params).id, body.data))
  } catch (e) {
    return errorResponse(e, "targets:chat")
  }
}
