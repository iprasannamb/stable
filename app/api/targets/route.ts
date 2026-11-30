import { parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { targetInputSchema } from "@/lib/targets/schema"
import { contextFor, errorResponse } from "@/lib/targets/http"
import { createTarget, listTargets } from "@/lib/targets/service"

export async function GET() {
  return Response.json(listTargets(db))
}

export async function POST(request: Request) {
  const body = await parseBody(request, targetInputSchema)
  if (!body.ok) return body.response
  try {
    return Response.json(createTarget(contextFor(request), body.data), { status: 201 })
  } catch (e) {
    return errorResponse(e, "targets:create")
  }
}
