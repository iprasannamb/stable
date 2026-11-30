import type { Metadata } from "next"
import { LoginScreen } from "@/components/auth/login-screen"

export const metadata: Metadata = { title: "Sign in · Student Portal" }

export default function StudentLoginPage() {
  return <LoginScreen portal="student" />
}
