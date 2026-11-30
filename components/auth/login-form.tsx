"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Portal = "admin" | "student" | "staff"
export type DemoAccount = { username: string; password: string; label: string }

const ID_LABEL: Record<Portal, { label: string; placeholder: string }> = {
  admin: { label: "Admin username", placeholder: "admin" },
  student: { label: "USN", placeholder: "4JN23CS001" },
  staff: { label: "Staff ID", placeholder: "STF001" },
}

/** Sign-in form for one portal. On success it follows ?next= (same-site paths only) or the portal home. */
export function LoginForm({ portal, demo }: { portal: Portal; demo: DemoAccount[] }) {
  const router = useRouter()
  const params = useSearchParams()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(u = username, p = password) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ portal, username: u, password: p }) })
      const body = (await res.json()) as { redirect?: string; error?: string; details?: { message: string }[] }
      if (!res.ok) return setError(body.details?.[0]?.message ?? body.error ?? "Sign-in failed.")
      const next = params.get("next")
      // Only same-portal, same-site paths: never an absolute URL (open redirect).
      const safe = next && next.startsWith("/") && !next.startsWith("//") && (portal === "admin" ? !/^\/(student|staff)\b/.test(next) : next.startsWith(`/${portal}`))
      router.replace(safe ? next : (body.redirect ?? "/"))
      router.refresh()
    } catch {
      setError("Couldn't reach the server. Is it running?")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="login-id">{ID_LABEL[portal].label}</Label>
        <Input
          id="login-id"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder={ID_LABEL[portal].placeholder}
          className="h-11 rounded-xl"
          required
          data-testid="login-username"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="login-password">Password</Label>
        <div className="relative">
          <Input
            id="login-password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 rounded-xl pr-11"
            required
            data-testid="login-password"
          />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      {error && (
        <p className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2.5 text-sm text-destructive" role="alert" data-testid="login-error">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {error}
        </p>
      )}

      <Button type="submit" className="h-11 rounded-xl text-base" disabled={busy} data-testid="login-submit">
        {busy ? <LoaderCircle className="animate-spin" /> : null} Sign in <ArrowRight />
      </Button>

      {demo.length > 0 && (
        <div className="rounded-xl border border-dashed border-border p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <KeyRound className="size-3.5" /> Demo accounts (synthetic data)
          </p>
          <div className="mt-2 flex flex-col gap-1.5">
            {demo.map((d) => (
              <button
                key={d.username}
                type="button"
                onClick={() => {
                  setUsername(d.username)
                  setPassword(d.password)
                  void submit(d.username, d.password)
                }}
                className="flex items-center justify-between gap-2 rounded-lg bg-raised px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
                data-testid={`demo-${d.username}`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{d.label}</span>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {d.username} · {d.password}
                  </span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  )
}
