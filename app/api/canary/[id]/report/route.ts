import { jsonError } from "@/lib/api"
import { adminOnly } from "@/lib/auth/dal"
import { CanaryError, getPlant, renderCanaryReport } from "@/lib/canary/lab"
import { db } from "@/lib/db"

/** The Canary marker report as a standalone HTML page (Save as PDF from the page). ?download=1 saves it as a file. */
export async function GET(request: Request, ctx: RouteContext<"/api/canary/[id]/report">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const { id } = await ctx.params
  try {
    const html = renderCanaryReport(getPlant(db, id))
    const download = new URL(request.url).searchParams.get("download") === "1"
    return new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        // Evidence holds attack payloads as text; this CSP blocks any script but the inline print button.
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'none'",
        ...(download ? { "content-disposition": `attachment; filename="canary-marker-${id}.html"` } : {}),
      },
    })
  } catch (e) {
    if (e instanceof CanaryError) return jsonError(e.status, e.message)
    throw e
  }
}
