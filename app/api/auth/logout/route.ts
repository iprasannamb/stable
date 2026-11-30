import { cookies } from "next/headers"
import { z } from "zod"
import { parseBody } from "@/lib/api"
import { cookieName, PORTALS } from "@/lib/auth/crypto"
import { logout } from "@/lib/auth/sessions"
import { db } from "@/lib/db"

const schema = z.object({ portal: z.enum(PORTALS) })

/** Ends the session for one portal: revokes it server-side and clears the cookie. */
export async function POST(request: Request) {
  const body = await parseBody(request, schema)
  if (!body.ok) return body.response
  const jar = await cookies()
  const name = cookieName(body.data.portal)
  logout(db, jar.get(name)?.value)
  jar.delete(name)
  return Response.json({ redirect: `/${body.data.portal}/login` })
}
