import type { Metadata } from "next"
import { LoginScreen } from "@/components/auth/login-screen"

export const metadata: Metadata = { title: "Sign in · Admin Portal" }

export default function AdminLoginPage() {
  return <LoginScreen portal="admin" />
}
