import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { listRuns, startScan } from "@/lib/scans/service"
import { getConnectedTarget } from "@/lib/targets/current"
import { contextFor, errorResponse } from "@/lib/targets/http"
import { adminOnly } from "@/lib/auth/dal"

const schema = z.object({
  targetId: z.string().min(1).optional(),
  suiteId: z.string().min(1),
  secureMode: z.boolean().default(false),
  concurrency: z.number().int().min(1).max(8).default(3),
  rerunOf: z.string().min(1).optional(),
})

export async function GET(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  return Response.json(listRuns(db))
}

/** Starts a scan in the background and returns the run (with its id) immediately. Progress streams over SSE. */
export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  const targetId = body.data.targetId ?? (await getConnectedTarget())?.id
  if (!targetId) return jsonError(400, "Connect a target first, or pass targetId.")
  try {
    return Response.json(startScan(contextFor(), { ...body.data, targetId }), { status: 202 })
  } catch (e) {
    return errorResponse(e, "scans:start")
  }
}
