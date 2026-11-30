import { cookies } from "next/headers"
import { z } from "zod"
import { jsonError, parseBody } from "@/lib/api"
import { PORTALS } from "@/lib/auth/crypto"
import { AuthError, login } from "@/lib/auth/sessions"
import { db } from "@/lib/db"

const schema = z.object({
  portal: z.enum(PORTALS),
  username: z.string().trim().min(1, "Enter your ID").max(60),
  password: z.string().min(1, "Enter your password").max(200),
})

const HOME = { admin: "/", student: "/student", staff: "/staff" } as const

/** Signs in to one portal and sets that portal's session cookie (httpOnly, SameSite=Lax). */
export async function POST(request: Request) {
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  try {
    const { cookie, user } = login(db, { ...body.data, userAgent: request.headers.get("user-agent") ?? "" })
    const jar = await cookies()
    jar.set(cookie.name, cookie.value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: cookie.expires })
    return Response.json({ user: { name: user.name, role: user.role }, redirect: HOME[body.data.portal] })
  } catch (e) {
    if (e instanceof AuthError) return jsonError(e.status, e.message)
    console.error("[auth:login]", e)
    return jsonError(500, "Sign-in failed. Try again.")
  }
}
