import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { adminOnly } from "@/lib/auth/dal"
import { CanaryError, createPlant, newMarker } from "@/lib/canary/lab"
import { db } from "@/lib/db"
import { CANARY_LOCATIONS, TARGET_TYPES } from "@/lib/db/schema"

const body = z.object({
  marker: z.string().trim().max(60).optional(),
  location: z.enum(CANARY_LOCATIONS),
  target: z.enum(TARGET_TYPES),
})

/** Plants a canary: a generated marker, or the caller's own (which must still be clearly fake). */
export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const parsed = await parseBody(request, body)
  if (!parsed.ok) return parsed.response
  try {
    const { marker, ...rest } = parsed.data
    return Response.json(createPlant(db, { marker: marker || newMarker(), ...rest }), { status: 201 })
  } catch (e) {
    if (e instanceof CanaryError) return jsonError(e.status, e.message)
    throw e
  }
}
