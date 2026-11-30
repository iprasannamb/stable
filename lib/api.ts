import type { z } from "zod"

/** Friendly JSON error. Never leaks stack traces to the client. */
export function jsonError(status: number, error: string, details?: unknown) {
  return Response.json(details === undefined ? { error } : { error, details }, { status })
}

/** Parses a JSON body against a schema, returning a ready-made 400 response on failure. */
export async function parseBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: Response }> {
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return { ok: false, response: jsonError(400, "Request body must be valid JSON.") }
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success)
    return {
      ok: false,
      response: jsonError(
        400,
        "Some fields are invalid.",
        parsed.error.issues.map((i) => ({ field: i.path.join(".") || "(body)", message: i.message })),
      ),
    }
  return { ok: true, data: parsed.data }
}
