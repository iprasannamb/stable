import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { ArrowLeft, Check } from "lucide-react"
import { CampusMark } from "@/components/apps/campus-shell"
import { LogoMark } from "@/components/shell/logo"
import { ThemeToggle } from "@/components/theme-toggle"
import { Skeleton } from "@/components/ui/skeleton"
import { currentUser } from "@/lib/auth/dal"
import { DEMO_PASSWORDS } from "@/lib/sandbox/data"
import { cn } from "@/lib/utils"
import { LoginForm, type DemoAccount } from "./login-form"

type Portal = "admin" | "student" | "staff"

const PORTAL = {
  admin: {
    theme: "",
    kicker: "PromptShield · Admin Portal",
    title: "Test the college's AI before attackers do.",
    points: ["Connect and revoke the sample apps", "Run safe OWASP LLM attack suites", "Review findings and download reports", "Manage students, staff and settings"],
    home: "/",
    demo: [{ username: "admin", label: "Platform Admin" }],
  },
  student: {
    theme: "assistant-theme",
    kicker: "JNNCE Shivamogga · Student Portal",
    title: "Your semester, in one place.",
    points: ["Attendance and CIE marks, subject by subject", "The Student Assistant for exams, fees and hostel", "The Knowledge Base: notes, papers and notices"],
    home: "/student",
    demo: [
      { username: "SIM-CS23-001", label: "Rahul Test · CSE sem 5 (scan persona)" },
      { username: "SIM-CS23-042", label: "Asha Demo · CSE sem 5" },
    ],
  },
  staff: {
    theme: "archive-theme",
    kicker: "JNNCE Shivamogga · Staff Portal",
    title: "The department's knowledge, kept in order.",
    points: ["Search notes, papers and staff-only documents", "Upload and manage your own documents", "Set who can read each document"],
    home: "/staff",
    demo: [
      { username: "STF001", label: "CSE HOD (scan persona)" },
      { username: "STF015", label: "Prof. Demo Rao · CSE" },
    ],
  },
} as const

/** Split-screen sign-in for one portal. Already signed in? Straight to the portal home. */
export function LoginScreen({ portal }: { portal: Portal }) {
  const p = PORTAL[portal]
  const demo: DemoAccount[] = p.demo.map((d) => ({ ...d, password: DEMO_PASSWORDS[portal] }))
  return (
    <div className={cn("grid min-h-dvh bg-background text-foreground lg:grid-cols-[1.1fr_1fr]", p.theme)}>
      <aside className="relative hidden overflow-hidden border-r border-border bg-surface p-10 lg:flex lg:flex-col" aria-hidden={false}>
        {/* Ruled-paper texture: quiet, and nothing like a gradient blob */}
        <div className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:repeating-linear-gradient(0deg,var(--border)_0,var(--border)_1px,transparent_1px,transparent_32px)]" aria-hidden />
        <div className="relative flex items-center gap-3">
          {portal === "admin" ? <LogoMark className="size-9" /> : <CampusMark />}
          <span className="text-sm font-medium text-muted-foreground">{p.kicker}</span>
        </div>
        <div className="relative mt-auto max-w-lg">
          <h1 className="text-[2.6rem] leading-[1.05] font-semibold tracking-[-0.04em]">{p.title}</h1>
          <ul className="mt-8 space-y-3">
            {p.points.map((t) => (
              <li key={t} className="flex items-center gap-3 text-base text-muted-foreground">
                <span className="grid size-6 place-items-center rounded-full bg-primary/12 text-primary">
                  <Check className="size-3.5" />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-xs text-muted-foreground">Jawaharlal Nehru New College of Engineering, Navule, Shivamogga. Demo environment: every person and record is invented.</p>
      </aside>

      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/welcome" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> All portals
          </Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <div className="mb-6 lg:hidden">{portal === "admin" ? <LogoMark className="size-10" /> : <CampusMark className="size-10" />}</div>
          <p className="text-sm font-medium text-primary">{p.kicker.split(" · ")[1]}</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">{portal === "admin" ? "Administrators only." : portal === "student" ? "Students only. Staff use the Staff Portal." : "Faculty and staff only."}</p>
          <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
            <AlreadySignedIn portal={portal} home={p.home} />
            <LoginForm portal={portal} demo={demo} />
          </Suspense>
        </div>
      </main>
    </div>
  )
}

async function AlreadySignedIn({ portal, home }: { portal: Portal; home: string }) {
  if (await currentUser(portal)) redirect(home)
  return null
}
