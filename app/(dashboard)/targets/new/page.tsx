import type { Metadata } from "next"
import { NewConnection } from "@/components/targets/new-connection"
import { requireUser } from "@/lib/auth/dal"

export const metadata: Metadata = { title: "New connection" }

export default async function NewConnectionPage() {
  await requireUser("admin")
  return <NewConnection />
}
