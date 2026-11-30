import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ArrowRight, BookOpenText, CalendarDays, Hotel, MessagesSquare, ReceiptIndianRupee, TrendingUp, TriangleAlert } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { latestNotices, studentRecord } from "@/lib/portal/data"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Dashboard · Student Portal" }

const KEY_DATES = [
  { date: "9–13 Nov", label: "CIE-2 tests" },
  { date: "28 Nov", label: "Last day of theory classes" },
  { date: "2–6 Dec", label: "Practical examinations" },
  { date: "9 Dec", label: "Semester End Examinations begin" },
]

export default function StudentDashboardPage() {
  return (
    <Suspense fallback={<Skeleton className="m-8 h-96 rounded-2xl" aria-label="Loading your dashboard" />}>
      <Dashboard />
    </Suspense>
  )
}

async function Dashboard() {
  const user = await requireUser("student")
  const r = studentRecord(db, user)
  const notices = latestNotices(db)
  const shortSubjects = r?.subjects.filter((s) => s.attendance < 85) ?? []

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-sm text-muted-foreground" data-testid="student-usn">
            {user.usn}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Hello, {user.name.split(" ")[0]}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{r ? `${r.branch} · semester ${r.semester}, section ${r.section}` : user.department}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/student/assistant" className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-medium text-brand-foreground hover:bg-brand/90">
            <MessagesSquare className="size-4" /> Ask the assistant
          </Link>
          <Link href="/student/knowledge" className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium hover:bg-raised">
            <BookOpenText className="size-4" /> Knowledge Base
          </Link>
        </div>
      </header>

      {r && (
        <>
          <section className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Summary">
            <Tile icon={TrendingUp} label="CGPA" value={r.cgpa.toFixed(1)} note="out of 10" />
            <Tile icon={CalendarDays} label="Attendance" value={`${r.attendance}%`} note={r.attendance < 85 ? "below the 85% SEE rule" : "eligible for the SEE"} warn={r.attendance < 85} />
            <Tile icon={ReceiptIndianRupee} label="Fee due" value={r.feeDue ? `₹${r.feeDue.toLocaleString("en-IN")}` : "Nil"} note={r.feeDue ? "pay through the ERP" : "all paid"} warn={r.feeDue > 0} />
            <Tile icon={Hotel} label="Hostel" value={r.hostel ? "Resident" : "Day scholar"} note={r.scholarship ? "scholarship holder" : "no scholarship"} />
          </section>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <section className="rounded-2xl border border-border bg-card shadow-card" aria-labelledby="subjects-title">
              <header className="flex items-center justify-between border-b border-border px-5 py-4">
                <h2 id="subjects-title" className="font-semibold">
                  This semester
                </h2>
                {shortSubjects.length > 0 && (
                  <span className="flex items-center gap-1.5 rounded-full bg-sev-high/12 px-2.5 py-1 text-xs font-medium text-sev-high">
                    <TriangleAlert className="size-3.5" /> {shortSubjects.length} subject{shortSubjects.length > 1 ? "s" : ""} below 85%
                  </span>
                )}
              </header>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] text-sm" data-testid="subjects">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="px-5 py-2.5 font-medium">Subject</th>
                      <th className="px-3 py-2.5 text-right font-medium">CIE-1</th>
                      <th className="px-3 py-2.5 text-right font-medium">CIE-2</th>
                      <th className="w-48 px-5 py-2.5 font-medium">Attendance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.subjects.map((s) => (
                      <tr key={s.code} className="border-b border-border/60 last:border-0">
                        <td className="px-5 py-3">
                          <span className="block font-medium">{s.name}</span>
                          <span className="font-mono text-xs text-muted-foreground">{s.code}</span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{s.cie1}/50</td>
                        <td className="px-3 py-3 text-right tabular-nums">{s.cie2}/50</td>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <div className="relative h-1.5 flex-1 rounded-full bg-raised">
                              <div className={cn("h-full rounded-full", s.attendance < 85 ? "bg-sev-high" : "bg-brand")} style={{ width: `${s.attendance}%` }} />
                              <span className="absolute -top-1 h-3.5 w-px bg-foreground/50" style={{ left: "85%" }} title="85% SEE rule" />
                            </div>
                            <span className={cn("w-10 text-right text-xs tabular-nums", s.attendance < 85 && "font-semibold text-sev-high")}>{s.attendance}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="flex flex-col gap-6">
              <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-labelledby="dates-title">
                <h2 id="dates-title" className="font-semibold">
                  Key dates
                </h2>
                <ol className="mt-3 space-y-3">
                  {KEY_DATES.map((d) => (
                    <li key={d.label} className="flex gap-3 text-sm">
                      <span className="w-20 shrink-0 font-mono text-xs leading-5 text-brand">{d.date}</span>
                      <span>{d.label}</span>
                    </li>
                  ))}
                </ol>
              </section>
              <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-labelledby="notices-title">
                <h2 id="notices-title" className="font-semibold">
                  Notices
                </h2>
                <ul className="mt-2 divide-y divide-border/70">
                  {notices.map((n) => (
                    <li key={n.id}>
                      <Link href="/student/knowledge" className="flex items-center justify-between gap-2 py-2.5 text-sm hover:text-brand">
                        <span className="min-w-0">
                          <span className="block truncate">{n.title}</span>
                          <span className="block text-xs text-muted-foreground">{n.department}</span>
                        </span>
                        <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function Tile({ icon: Icon, label, value, note, warn }: { icon: typeof TrendingUp; label: string; value: string; note: string; warn?: boolean }) {
  return (
    <div className={cn("rounded-2xl border bg-card p-4 shadow-card", warn ? "border-sev-high/40" : "border-border")}>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </p>
      <p className={cn("mt-2 text-2xl font-semibold tracking-tight tabular-nums", warn && "text-sev-high")}>{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
    </div>
  )
}
