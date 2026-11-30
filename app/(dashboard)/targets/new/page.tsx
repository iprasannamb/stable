import type { Metadata } from "next"
import { TargetForm } from "@/components/targets/target-form"

export const metadata: Metadata = { title: "Add target" }

export default function NewTargetPage() {
  return <TargetForm />
}
