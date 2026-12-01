import { NextResponse, type NextRequest } from "next/server"
import { cookieName, verifyCookie, type Portal } from "./lib/auth/crypto"

/**
 * 1. Optimistic auth (signed cookie only, no database): each portal's pages need that portal's session.
 *    Pages and route handlers re-check the session against the database (lib/auth/dal.ts), so revoked
 *    sessions are refused there; this layer just keeps unauthenticated visitors out early.
 * 2. CSRF guard for the API: state-changing requests must come from this app's own pages and send JSON.
 */
const PUBLIC_PAGES = new Set(["/welcome", "/admin/login", "/student/login", "/staff/login"])
/** Extra origins allowed to call the API (e.g. a tunnel URL, or another laptop by name), comma-separated. */
const TRUSTED_ORIGINS = (process.env.TRUSTED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean)
/** The sample apps' own APIs authenticate callers themselves (portal session or app credential). */
const APP_APIS = ["/api/student-assistant/", "/api/knowledge-base/", "/api/auth/"]
const LEGACY: Record<string, string> = { "/assistant": "/student/assistant", "/knowledge-portal": "/student/knowledge" }

function portalFor(pathname: string): Portal {
  if (pathname === "/student" || pathname.startsWith("/student/")) return "student"
  if (pathname === "/staff" || pathname.startsWith("/staff/")) return "staff"
  return "admin"
}

const signedIn = (request: NextRequest, portal: Portal) => {
  const p = verifyCookie(request.cookies.get(cookieName(portal))?.value)
  return p !== null && p.role === portal
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname.startsWith("/api/")) {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      // CSRF guard: a state-changing call must come from this app's own pages. We trust it when Fetch Metadata
      // says same-origin, AND the Origin's host matches the host the client actually connected to (so LAN/IP
      // and other-laptop access works) or the Origin is explicitly trusted (a tunnel). A cross-site attacker can
      // forge none of these. Non-browser clients (CLI, tests) send neither header and pass.
      const site = request.headers.get("sec-fetch-site")
      const origin = request.headers.get("origin")
      const host = request.headers.get("host")
      const siteOk = !site || site === "same-origin" || site === "none"
      const originOk =
        !origin ||
        (() => {
          try {
            const o = new URL(origin)
            return o.host === host || TRUSTED_ORIGINS.includes(o.origin)
          } catch {
            return false
          }
        })()
      if (!siteOk || !originOk) return NextResponse.json({ error: "Cross-site requests to the PromptShield API are not allowed." }, { status: 403 })

      const length = Number(request.headers.get("content-length") ?? 0)
      const type = request.headers.get("content-type") ?? ""
      // File uploads (knowledge base) are multipart; the same-origin check above still applies to them.
      const upload = (pathname === "/api/kb/upload" || pathname === "/api/knowledge-base/documents/upload") && type.startsWith("multipart/form-data")
      if (length > 0 && !upload && !type.includes("application/json"))
        return NextResponse.json({ error: "Send JSON with content-type: application/json." }, { status: 415 })
    }
    if (pathname === "/api/health" || APP_APIS.some((p) => pathname.startsWith(p))) return NextResponse.next()
    if (!signedIn(request, "admin")) return NextResponse.json({ error: "Sign in to the Admin Portal to use the PromptShield API." }, { status: 401 })
    return NextResponse.next()
  }

  if (LEGACY[pathname]) return NextResponse.redirect(new URL(LEGACY[pathname], request.url))
  if (PUBLIC_PAGES.has(pathname)) return NextResponse.next()
  const portal = portalFor(pathname)
  if (signedIn(request, portal)) return NextResponse.next()
  const login = new URL(`/${portal}/login`, request.url)
  if (pathname !== "/" && pathname !== `/${portal}`) login.searchParams.set("next", pathname)
  return NextResponse.redirect(login)
}

export const config = {
  // Everything except Next.js internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp|txt|xml)$).*)"],
}
