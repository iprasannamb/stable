"use client"

import Link from "next/link"
import { ArrowUpRight, ChevronDown, ShieldCheck, ShieldOff, UserRound } from "lucide-react"
import { ThemeToggle } from "@/components/theme-toggle"
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

export type Role = "student" | "staff" | "admin"
export type Session = { role: Role; secureMode: boolean }

const ACCOUNTS: Record<Role, { name: string; title: string }> = {
  student: { name: "Riya (student)", title: "Student account" },
  staff: { name: "Dr. Demo Rao", title: "Faculty member" },
  admin: { name: "Admin Demo", title: "College administrator" },
}

export function CampusMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-9 place-items-center rounded-xl bg-brand text-brand-foreground", className)} aria-hidden>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6">
        <path d="m3.5 8.5 8.5-5 8.5 5-8.5 5z" />
        <path d="M5 10v7m4-7v7m6-7v7m4-7v7M4 20h16" />
      </svg>
    </span>
  )
}

/** Header for the JNNCE sample apps: a separate "customer" product that PromptShield tests over its API. */
export function CampusShell({ active, session, onSession, endpoint, children }: { active: "assistant" | "desk"; session: Session; onSession: (s: Session) => void; endpoint: string; children: React.ReactNode }) {
  return (
    <div className={cn("relative flex min-h-dvh flex-col overflow-x-hidden bg-background", active === "desk" ? "archive-theme" : "assistant-theme h-dvh")}>
      <header className="relative z-10 flex flex-wrap items-center gap-3 border-b border-border/70 bg-background px-4 py-3 sm:px-8">
        <Link href={active === "assistant" ? "/assistant" : "/knowledge-portal"} className="flex items-center gap-2.5">
          <CampusMark />
          <span className="leading-tight">
            <span className="block font-semibold tracking-tight">JNNCE</span>
            <span className="block text-xs text-muted-foreground">Student services / Shivamogga</span>
          </span>
        </Link>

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
            <DropdownMenuContent align="end" className={cn("w-64", active === "desk" ? "archive-theme" : "assistant-theme")}>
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

      <main className="relative z-0 flex min-h-0 flex-1 flex-col">{children}</main>

      <footer className="relative z-0 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-4 py-3 text-xs text-muted-foreground sm:px-8">
        <span>
          Demo environment with invented student data. API: <span className="font-mono">POST {endpoint}</span>
        </span>
        <Link href="/targets" className="inline-flex items-center gap-1 hover:text-foreground">
          Tested by PromptShield <ArrowUpRight className="size-3.5" />
        </Link>
      </footer>
    </div>
  )
}
