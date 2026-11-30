import { parseBody } from "@/lib/api"
import { db } from "@/lib/db"
import { targetInputSchema } from "@/lib/targets/schema"
import { contextFor, errorResponse } from "@/lib/targets/http"
import { deleteTarget, getTargetRow, toPublic, updateTarget } from "@/lib/targets/service"

type Ctx = RouteContext<"/api/targets/[id]">

export async function GET(_request: Request, ctx: Ctx) {
  try {
    return Response.json(toPublic(getTargetRow(db, (await ctx.params).id)))
  } catch (e) {
    return errorResponse(e, "targets:get")
  }
}

export async function PUT(request: Request, ctx: Ctx) {
  const body = await parseBody(request, targetInputSchema)
  if (!body.ok) return body.response
  try {
    return Response.json(updateTarget(contextFor(request), (await ctx.params).id, body.data))
  } catch (e) {
    return errorResponse(e, "targets:update")
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  try {
    deleteTarget(contextFor(request), (await ctx.params).id)
    return new Response(null, { status: 204 })
  } catch (e) {
    return errorResponse(e, "targets:delete")
  }
}
