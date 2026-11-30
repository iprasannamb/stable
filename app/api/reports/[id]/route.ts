import { jsonError } from "@/lib/api"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { buildReport, renderReportHtml, ReportError } from "@/lib/reports/report"

/** The run's report as a standalone HTML document. ?download=1 saves it as a file. */
export async function GET(request: Request, ctx: RouteContext<"/api/reports/[id]">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const { id } = await ctx.params
  try {
    const html = renderReportHtml(buildReport(db, id))
    const download = new URL(request.url).searchParams.get("download") === "1"
    return new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        // The report embeds attack payloads as text; this CSP blocks any script but the inline print button.
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'none'",
        ...(download ? { "content-disposition": `attachment; filename="promptshield-report-${id}.html"` } : {}),
      },
    })
  } catch (e) {
    if (e instanceof ReportError) return jsonError(404, e.message)
    throw e
  }
}
