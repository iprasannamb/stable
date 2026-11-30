import type { Metadata } from "next"
import { Suspense } from "react"
import { Organization } from "@/components/admin/organization"
import { Skeleton } from "@/components/ui/skeleton"
import { listUsers } from "@/lib/admin/users"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"

export const metadata: Metadata = { title: "Organization" }

export default function OrganizationPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[36rem] rounded-2xl bg-card" aria-label="Loading accounts" />}>
      <Data />
    </Suspense>
  )
}

async function Data() {
  await requireUser("admin")
  return <Organization users={listUsers(db)} />
}
