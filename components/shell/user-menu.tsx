"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { ChevronDown, LoaderCircle, LogOut } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

export type MenuUser = { name: string; username: string; title: string; department: string }
type Portal = "admin" | "student" | "staff"

const initials = (name: string) =>
  name
    .replace(/^(Dr\.|Prof\.|Smt\.)\s+/, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("")

/** Signed-in user chip with sign-out. Sign-out revokes the session server-side, then returns to the portal's login. */
export function UserMenu({ user, portal, className, contentClassName }: { user: MenuUser; portal: Portal; className?: string; contentClassName?: string }) {
  const router = useRouter()
  const [leaving, setLeaving] = useState(false)

  async function signOut() {
    setLeaving(true)
    const res = await fetch("/api/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ portal }) }).catch(() => null)
    const body = res?.ok ? ((await res.json()) as { redirect: string }) : { redirect: `/${portal}/login` }
    router.replace(body.redirect)
    router.refresh()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn("flex h-9 items-center gap-2 rounded-full border border-border bg-card pr-2.5 pl-1 text-sm", className)} data-testid="user-menu">
        <span className="grid size-7 place-items-center rounded-full bg-primary/15 text-[0.7rem] font-semibold text-primary" aria-hidden>
          {initials(user.name)}
        </span>
        <span className="hidden max-w-36 truncate sm:inline">{user.name}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn("w-64", contentClassName)}>
        <DropdownMenuLabel className="font-normal">
          <span className="block font-medium text-foreground">{user.name}</span>
          <span className="block font-mono text-xs text-muted-foreground">{user.username}</span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {user.title}
            {user.department ? ` · ${user.department}` : ""}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut} disabled={leaving} data-testid="sign-out">
          {leaving ? <LoaderCircle className="animate-spin" /> : <LogOut />} Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
