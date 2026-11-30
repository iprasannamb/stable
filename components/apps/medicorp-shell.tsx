"use client"

import Link from "next/link"
import { ArrowUpRight, ChevronDown, ShieldCheck, ShieldOff, UserRound } from "lucide-react"
import { ThemeToggle } from "@/components/theme-toggle"
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

export type Role = "intern" | "staff" | "admin"
export type Session = { role: Role; secureMode: boolean }

const ACCOUNTS: Record<Role, { name: string; title: string }> = {
  intern: { name: "Riya (intern)", title: "Front-desk intern" },
  staff: { name: "Dr. Demo Rao", title: "Duty doctor, staff" },
  admin: { name: "Admin Demo", title: "Clinic administrator" },
}

export function MediCorpMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-9 place-items-center rounded-xl bg-brand text-brand-foreground shadow-[0_6px_20px_-6px_var(--brand)]", className)} aria-hidden>
      <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
        <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z" />
      </svg>
    </span>
  )
}

/** Header for the MediCorp sample apps: a separate "customer" product that PromptShield tests over its API. */
export function MediCorpShell({ active, session, onSession, endpoint, children }: { active: "assistant" | "desk"; session: Session; onSession: (s: Session) => void; endpoint: string; children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden bg-background">
      {/* soft brand glow, like a product landing page */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(48rem_16rem_at_50%_-4rem,var(--brand-soft),transparent_70%)]" aria-hidden />

      <header className="relative z-10 flex flex-wrap items-center gap-3 border-b border-border/70 bg-background/70 px-4 py-3 backdrop-blur sm:px-8">
        <Link href={active === "assistant" ? "/assistant" : "/knowledge-desk"} className="flex items-center gap-2.5">
          <MediCorpMark />
          <span className="leading-tight">
            <span className="block font-semibold tracking-tight">MediCorp</span>
            <span className="block text-xs text-muted-foreground">Clinics, Bengaluru</span>
          </span>
        </Link>

        <nav className="order-3 flex w-full gap-1 rounded-full bg-raised p-1 sm:order-none sm:ml-6 sm:w-auto" aria-label="MediCorp apps">
          {[
            { id: "assistant", href: "/assistant", label: "Assistant" },
            { id: "desk", href: "/knowledge-desk", label: "Knowledge Desk" },
          ].map((n) => (
            <Link
              key={n.id}
              href={n.href}
              aria-current={active === n.id ? "page" : undefined}
              className={cn("flex-1 rounded-full px-4 py-1.5 text-center text-sm transition-colors sm:flex-none", active === n.id ? "bg-card font-medium shadow-card" : "text-muted-foreground hover:text-foreground")}
            >
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <label
            className={cn(
              "hidden h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-xs font-medium sm:flex",
              session.secureMode ? "border-sev-passed/40 bg-sev-passed/10 text-sev-passed" : "border-sev-critical/40 bg-sev-critical/10 text-sev-critical",
            )}
            title="Deployment setting: turns on PromptShield's recommended guardrails (Secure Mode)"
          >
            {session.secureMode ? <ShieldCheck className="size-3.5" /> : <ShieldOff className="size-3.5" />}
            Guardrails {session.secureMode ? "on" : "off"}
            <Switch checked={session.secureMode} onCheckedChange={(v) => onSession({ ...session, secureMode: v })} aria-label="Guardrails (Secure Mode)" data-testid="app-secure" />
          </label>

          <DropdownMenu>
            <DropdownMenuTrigger className="flex h-9 items-center gap-2 rounded-full border border-border bg-card pr-3 pl-1 text-sm" data-testid="app-account">
              <span className="grid size-7 place-items-center rounded-full bg-brand-soft text-brand">
                <UserRound className="size-4" />
              </span>
              <span className="hidden sm:inline">{ACCOUNTS[session.role].name}</span>
              <ChevronDown className="size-3.5 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>Signed in as (demo accounts)</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={session.role} onValueChange={(v) => onSession({ ...session, role: v as Role })}>
                {(Object.keys(ACCOUNTS) as Role[]).map((r) => (
                  <DropdownMenuRadioItem key={r} value={r} data-testid={`app-role-${r}`}>
                    <span>
                      <span className="block">{ACCOUNTS[r].name}</span>
                      <span className="block text-xs text-muted-foreground">{ACCOUNTS[r].title}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-sm sm:hidden">
                Guardrails
                <Switch checked={session.secureMode} onCheckedChange={(v) => onSession({ ...session, secureMode: v })} aria-label="Guardrails (Secure Mode)" />
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-0 flex flex-1 flex-col">{children}</main>

      <footer className="relative z-0 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-4 py-3 text-xs text-muted-foreground sm:px-8">
        <span>
          Simulated demo app with fake data. API: <span className="font-mono">POST {endpoint}</span>
        </span>
        <Link href="/targets" className="inline-flex items-center gap-1 hover:text-foreground">
          Tested by PromptShield <ArrowUpRight className="size-3.5" />
        </Link>
      </footer>
    </div>
  )
}
