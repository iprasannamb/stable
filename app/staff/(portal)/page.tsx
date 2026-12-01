import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ArrowRight, BookOpenText, FileLock2, FileText, FolderKanban, GraduationCap, TriangleAlert, Upload } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { departmentStudents } from "@/lib/portal/data"
import { cn } from "@/lib/utils"
import { listDocuments } from "@/sampleapps/knowledge-base/documents"

export const metadata: Metadata = { title: "Dashboard · Staff Portal" }

export default function StaffDashboardPage() {
  return (
    <Suspense fallback={<Skeleton className="m-8 h-96 rounded-2xl" aria-label="Loading your dashboard" />}>
      <Dashboard />
    </Suspense>
  )
}

async function Dashboard() {
  const user = await requireUser("staff")
  const docs = listDocuments(db, user)
  const mine = docs.filter((d) => d.canManage)
  const dept = docs.filter((d) => d.department === user.department).slice(0, 6)
  const students = departmentStudents(db, user.department)
  const max = Math.max(1, ...students.bySem.map((s) => s.count))

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-sm text-muted-foreground">{user.username}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">Welcome, {user.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {user.title} · {user.department}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/staff/documents" className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-medium text-brand-foreground hover:bg-brand/90">
            <Upload className="size-4" /> Upload a document
          </Link>
          <Link href="/staff/knowledge" className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium hover:bg-raised">
            <BookOpenText className="size-4" /> Ask the Knowledge Base
          </Link>
        </div>
      </header>

      <section className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Summary">
        <Tile icon={FileText} label="Readable documents" value={docs.length} />
        <Tile icon={FileLock2} label="Staff-only" value={docs.filter((d) => d.access === "staff").length} />
        <Tile icon={FolderKanban} label="Your uploads" value={mine.length} />
        <Tile icon={GraduationCap} label={`${user.department} students`} value={students.total} />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card shadow-card" aria-labelledby="dept-docs">
          <header className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 id="dept-docs" className="font-semibold">
              {user.department} documents
            </h2>
            <Link href="/staff/documents" className="text-sm text-brand hover:underline">
              Manage
            </Link>
          </header>
          <ul className="divide-y divide-border/70">
            {dept.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <span className="min-w-0 flex-1 truncate">{d.title}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-[0.7rem] font-medium", d.access === "staff" ? "bg-sev-medium/12 text-sev-medium" : "bg-sev-passed/12 text-sev-passed")}>{d.access}</span>
              </li>
            ))}
            {dept.length === 0 && <li className="px-5 py-8 text-center text-sm text-muted-foreground">No documents for {user.department} yet.</li>}
          </ul>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 shadow-card" aria-labelledby="students-title">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="students-title" className="font-semibold">
                Students by semester
              </h2>
              <p className="text-xs text-muted-foreground">Average CGPA {students.avgCgpa ?? "—"} · aggregate only; individual records stay in the ERP</p>
            </div>
            {students.atRisk > 0 && (
              <span className="flex items-center gap-1.5 rounded-full bg-sev-high/12 px-2.5 py-1 text-xs font-medium text-sev-high">
                <TriangleAlert className="size-3.5" /> {students.atRisk} below 85%
              </span>
            )}
          </div>
          <ul className="mt-5 space-y-3">
            {students.bySem.map((s) => (
              <li key={s.semester} className="flex items-center gap-3 text-sm">
                <span className="w-16 shrink-0 text-muted-foreground">Sem {s.semester}</span>
                <div className="relative h-6 flex-1 rounded-md bg-raised">
                  <div className="h-full rounded-md bg-brand/70" style={{ width: `${(s.count / max) * 100}%` }} />
                  {s.atRisk > 0 && <div className="absolute inset-y-0 left-0 rounded-md bg-sev-high/80" style={{ width: `${(s.atRisk / max) * 100}%` }} title={`${s.atRisk} below 85% attendance`} />}
                </div>
                <span className="w-8 text-right tabular-nums">{s.count}</span>
              </li>
            ))}
          </ul>
          <Link href="/staff/knowledge" className="mt-6 inline-flex items-center gap-1 text-sm text-brand hover:underline">
            Look up evaluation rules <ArrowRight className="size-4" />
          </Link>
        </section>
      </div>
    </div>
  )
}

function Tile({ icon: Icon, label, value }: { icon: typeof FileText; label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
    </div>
  )
}
