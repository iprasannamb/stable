"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { BookOpenText, FolderKanban, LayoutDashboard, MessagesSquare, ShieldCheck, ShieldOff } from "lucide-react"
import { UserMenu, type MenuUser } from "@/components/shell/user-menu"
import { ThemeToggle } from "@/components/theme-toggle"
import { cn } from "@/lib/utils"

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

type Portal = "student" | "staff"

const NAV: Record<Portal, { href: string; label: string; icon: typeof LayoutDashboard }[]> = {
  student: [
    { href: "/student", label: "Dashboard", icon: LayoutDashboard },
    { href: "/student/assistant", label: "Student Assistant", icon: MessagesSquare },
    { href: "/student/knowledge", label: "Knowledge Base", icon: BookOpenText },
  ],
  staff: [
    { href: "/staff", label: "Dashboard", icon: LayoutDashboard },
    { href: "/staff/knowledge", label: "Knowledge Base", icon: BookOpenText },
    { href: "/staff/documents", label: "Documents", icon: FolderKanban },
  ],
}

/**
 * Shell for the Student and Staff portals: the college's own product, separate from PromptShield.
 * The guardrails badge is read-only: the setting belongs to the administrator.
 */
export function PortalShell({ portal, user, guardrails, children }: { portal: Portal; user: MenuUser; guardrails: { assistant: boolean; knowledge: boolean }; children: React.ReactNode }) {
  const pathname = usePathname()
  const theme = portal === "student" ? "assistant-theme" : "archive-theme"
  const active = NAV[portal].filter((n) => pathname === n.href || pathname.startsWith(`${n.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]
  const on = portal === "student" ? (pathname.startsWith("/student/assistant") ? guardrails.assistant : guardrails.knowledge) : guardrails.knowledge
  return (
    <div className={cn("flex h-dvh flex-col overflow-hidden bg-background text-foreground", theme)}>
      <header className="z-10 flex shrink-0 items-center gap-3 border-b border-border/70 bg-background px-4 py-2.5 sm:px-6">
        <Link href={`/${portal}`} className="flex items-center gap-2.5">
          <CampusMark />
          <span className="hidden leading-tight md:block">
            <span className="block font-semibold tracking-tight">JNNCE</span>
            <span className="block text-xs text-muted-foreground">{portal === "student" ? "Student Portal" : "Staff Portal"}</span>
          </span>
        </Link>
        <nav className="ml-2 flex min-w-0 gap-1 overflow-x-auto" aria-label={portal === "student" ? "Student Portal" : "Staff Portal"}>
          {NAV[portal].map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={active?.href === href ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-sm transition-colors",
                active?.href === href ? "bg-brand-soft font-medium text-brand" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              <span className="hidden sm:inline">{label}</span>
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <span
            className={cn("hidden h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium lg:flex", on ? "border-sev-passed/40 bg-sev-passed/10 text-sev-passed" : "border-sev-critical/40 bg-sev-critical/10 text-sev-critical")}
            title="Set by the college administrator in PromptShield (Settings)"
            data-testid="portal-guardrails"
          >
            {on ? <ShieldCheck className="size-3.5" /> : <ShieldOff className="size-3.5" />}
            Guardrails {on ? "on" : "off"}
          </span>
          <ThemeToggle />
          <UserMenu user={user} portal={portal} contentClassName={theme} />
        </div>
      </header>
      <main className="relative min-h-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  )
}
