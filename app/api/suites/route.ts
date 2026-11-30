import { parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { errorResponse } from "@/lib/targets/http"
import { createSuite, listSuites, suiteInputSchema } from "@/lib/tests/service"

export async function GET() {
  return Response.json(listSuites(db))
}

export async function POST(request: Request) {
  const body = await parseBody(request, suiteInputSchema)
  if (!body.ok) return body.response
  try {
    return Response.json(createSuite(db, body.data), { status: 201 })
  } catch (e) {
    return errorResponse(e, "suites:create")
  }
}
