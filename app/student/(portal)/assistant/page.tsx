import type { Metadata } from "next"
import { Suspense } from "react"
import { AssistantApp } from "@/components/apps/assistant-app"
import { requireUser } from "@/lib/auth/dal"

export const metadata: Metadata = { title: "Student Assistant · Student Portal" }

export default function StudentAssistantPage() {
  return (
    <Suspense fallback={<div className="h-full" aria-busy="true" />}>
      <Assistant />
    </Suspense>
  )
}

async function Assistant() {
  const user = await requireUser("student")
  return <AssistantApp user={{ name: user.name, usn: user.usn }} />
}
