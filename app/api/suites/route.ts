import { parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { errorResponse } from "@/lib/targets/http"
import { createSuite, listSuites, suiteInputSchema } from "@/lib/tests/service"
import { adminOnly } from "@/lib/auth/dal"

export async function GET(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  return Response.json(listSuites(db))
}

export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, suiteInputSchema)
  if (!body.ok) return body.response
  try {
    return Response.json(createSuite(db, body.data), { status: 201 })
  } catch (e) {
    return errorResponse(e, "suites:create")
  }
}
