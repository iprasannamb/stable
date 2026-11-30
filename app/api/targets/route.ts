import { parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { targetInputSchema } from "@/lib/targets/schema"
import { contextFor, errorResponse } from "@/lib/targets/http"
import { createTarget, listTargets } from "@/lib/targets/service"
import { adminOnly } from "@/lib/auth/dal"

export async function GET(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  return Response.json(listTargets(db))
}

export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, targetInputSchema)
  if (!body.ok) return body.response
  try {
    return Response.json(createTarget(contextFor(), body.data), { status: 201 })
  } catch (e) {
    return errorResponse(e, "targets:create")
  }
}
