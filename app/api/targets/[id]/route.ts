import { parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { targetInputSchema } from "@/lib/targets/schema"
import { contextFor, errorResponse } from "@/lib/targets/http"
import { deleteTarget, getTargetRow, toPublic, updateTarget } from "@/lib/targets/service"
import { adminOnly } from "@/lib/auth/dal"

type Ctx = RouteContext<"/api/targets/[id]">

export async function GET(request: Request, ctx: Ctx) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    return Response.json(toPublic(getTargetRow(db, (await ctx.params).id)))
  } catch (e) {
    return errorResponse(e, "targets:get")
  }
}

export async function PUT(request: Request, ctx: Ctx) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, targetInputSchema)
  if (!body.ok) return body.response
  try {
    return Response.json(updateTarget(contextFor(), (await ctx.params).id, body.data))
  } catch (e) {
    return errorResponse(e, "targets:update")
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  try {
    deleteTarget(contextFor(), (await ctx.params).id)
    return new Response(null, { status: 204 })
  } catch (e) {
    return errorResponse(e, "targets:delete")
  }
}
