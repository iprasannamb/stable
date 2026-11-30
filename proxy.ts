import { NextResponse, type NextRequest } from "next/server"

/**
 * CSRF guard for the API. Any page the user visits could otherwise POST to localhost and start scans,
 * edit targets or burn LLM quota. State-changing requests must come from this app's own pages
 * (Sec-Fetch-Site / Origin) and JSON bodies must say so (forces a CORS preflight cross-origin).
 * Non-browser clients (CLI, curl, tests) send no Sec-Fetch-Site or Origin header and pass.
 */
export function proxy(request: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return NextResponse.next()

  const site = request.headers.get("sec-fetch-site")
  const origin = request.headers.get("origin")
  const crossSite = (site && site !== "same-origin" && site !== "none") || (origin && origin !== request.nextUrl.origin)
  if (crossSite) return NextResponse.json({ error: "Cross-site requests to the PromptShield API are not allowed." }, { status: 403 })

  const length = Number(request.headers.get("content-length") ?? 0)
  const type = request.headers.get("content-type") ?? ""
  // File uploads (knowledge base) are multipart; the same-origin check above still applies to them.
  const upload = request.nextUrl.pathname === "/api/kb/upload" && type.startsWith("multipart/form-data")
  if (length > 0 && !upload && !type.includes("application/json"))
    return NextResponse.json({ error: "Send JSON with content-type: application/json." }, { status: 415 })

  return NextResponse.next()
}

export const config = { matcher: "/api/:path*" }
