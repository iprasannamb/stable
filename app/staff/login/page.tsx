import type { Metadata } from "next"
import { LoginScreen } from "@/components/auth/login-screen"

export const metadata: Metadata = { title: "Sign in · Staff Portal" }

export default function StaffLoginPage() {
  return <LoginScreen portal="staff" />
}
