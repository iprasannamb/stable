"use client"

import { useRouter } from "next/navigation"
import { useMemo, useState, useTransition } from "react"
import { BadgeCheck, GraduationCap, Search, ShieldCheck, UserRound, UsersRound } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { RelativeTime } from "@/components/relative-time"
import { Switch } from "@/components/ui/switch"
import type { OrgUser } from "@/lib/admin/users"
import { cn } from "@/lib/utils"

const ROLE_TABS = [
  { value: "all", label: "Everyone", icon: UsersRound },
  { value: "student", label: "Students", icon: GraduationCap },
  { value: "staff", label: "Staff", icon: UserRound },
  { value: "admin", label: "Admins", icon: ShieldCheck },
] as const
const PAGE = 40

/** Accounts across the three portals: search, filter by role and department, enable or disable. */
export function Organization({ users }: { users: OrgUser[] }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [role, setRole] = useState<(typeof ROLE_TABS)[number]["value"]>("all")
  const [dept, setDept] = useState("all")
  const [q, setQ] = useState("")
  const [limit, setLimit] = useState(PAGE)
  const departments = useMemo(() => [...new Set(users.map((u) => u.department))].sort(), [users])
  const shown = users.filter(
    (u) => (role === "all" || u.role === role) && (dept === "all" || u.department === dept) && (!q || `${u.name} ${u.username} ${u.email}`.toLowerCase().includes(q.toLowerCase())),
  )

  async function toggle(u: OrgUser, active: boolean) {
    const res = await fetch(`/api/admin/users/${u.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ active }) })
    if (!res.ok) return toast.error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't update the account.")
    toast.success(active ? `${u.name} can sign in again` : `${u.name} is disabled`, { description: active ? undefined : "Their sessions were ended." })
    startTransition(() => router.refresh())
  }

  const count = (r: string) => (r === "all" ? users.length : users.filter((u) => u.role === r).length)

  return (
    <div className="flex flex-col gap-4">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Accounts">
        {ROLE_TABS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => setRole(value)}
            aria-pressed={role === value}
            className={cn("rounded-2xl border bg-card p-4 text-left shadow-card transition-colors", role === value ? "border-primary/50 ring-1 ring-primary/20" : "border-border hover:border-foreground/20")}
            data-testid={`org-${value}`}
          >
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon className="size-3.5" /> {label}
            </p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{count(value)}</p>
            <p className="text-xs text-muted-foreground">{users.filter((u) => (value === "all" || u.role === value) && u.signedIn).length} signed in now</p>
          </button>
        ))}
      </section>

      <section className="min-w-0 rounded-2xl border border-border bg-card shadow-card">
        <header className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-4">
          <h2 className="mr-auto text-base font-semibold">Accounts</h2>
          <select value={dept} onChange={(e) => setDept(e.target.value)} className="h-9 rounded-full border border-input bg-transparent px-3 text-sm" aria-label="Department">
            <option value="all">All departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, USN, staff ID or email" className="h-9 w-64 rounded-full pl-8" aria-label="Search accounts" />
          </div>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-sm" data-testid="org-table">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border bg-raised/50">
                <th className="px-5 py-2.5 font-medium">Account</th>
                <th className="px-3 py-2.5 font-medium">Portal</th>
                <th className="px-3 py-2.5 font-medium">Department</th>
                <th className="px-3 py-2.5 font-medium">Academic</th>
                <th className="px-3 py-2.5 font-medium">Last sign-in</th>
                <th className="px-5 py-2.5 text-right font-medium">Active</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map((u) => (
                <tr key={u.id} className="border-b border-border/60 last:border-0" data-testid={`org-row-${u.id}`}>
                  <td className="px-5 py-2.5">
                    <span className="flex items-center gap-2 font-medium">
                      {u.name}
                      {u.signedIn && <span className="size-1.5 rounded-full bg-sev-passed" title="Signed in now" />}
                      {u.testPersona && (
                        <Badge className="bg-primary/12 text-primary">
                          <BadgeCheck className="size-3" /> scan persona
                        </Badge>
                      )}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">{u.username}</span>
                  </td>
                  <td className="px-3 py-2.5 capitalize">{u.role}</td>
                  <td className="px-3 py-2.5">{u.department}</td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground tabular-nums">
                    {u.role === "student" ? `Sem ${u.semester} · CGPA ${u.cgpa} · ${u.attendance}% att.` : u.title}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted-foreground">{u.lastLoginAt ? <RelativeTime date={u.lastLoginAt} /> : "never"}</td>
                  <td className="px-5 py-2.5 text-right">
                    <Switch checked={u.active} onCheckedChange={(v) => toggle(u, v)} aria-label={`${u.active ? "Disable" : "Enable"} ${u.name}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <footer className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted-foreground">
          <span>
            Showing {Math.min(limit, shown.length)} of {shown.length}
          </span>
          {shown.length > limit && (
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => setLimit((l) => l + PAGE)}>
              Show more
            </button>
          )}
        </footer>
      </section>
    </div>
  )
}
