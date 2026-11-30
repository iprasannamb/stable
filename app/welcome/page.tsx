import type { Metadata } from "next"
import Link from "next/link"
import { ArrowUpRight, BookOpenText, GraduationCap, MessagesSquare, Radar, ShieldCheck, UploadCloud } from "lucide-react"
import { CampusMark } from "@/components/apps/campus-shell"
import { LogoMark } from "@/components/shell/logo"
import { ThemeToggle } from "@/components/theme-toggle"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Choose a portal", description: "JNNCE Student, Staff and Admin portals" }

const PORTALS = [
  {
    href: "/student/login",
    theme: "assistant-theme",
    name: "Student Portal",
    who: "For students",
    icon: GraduationCap,
    blurb: "Your dashboard, the Student Assistant (LLM) and the Knowledge Base (RAG).",
    items: [
      { icon: MessagesSquare, text: "Student Assistant" },
      { icon: BookOpenText, text: "Knowledge Base" },
    ],
  },
  {
    href: "/staff/login",
    theme: "archive-theme",
    name: "Staff Portal",
    who: "For faculty and staff",
    icon: BookOpenText,
    blurb: "The Knowledge Base with staff-only documents, plus upload and document management.",
    items: [
      { icon: BookOpenText, text: "Knowledge Base" },
      { icon: UploadCloud, text: "Document management" },
    ],
  },
  {
    href: "/admin/login",
    theme: "",
    name: "Admin Portal",
    who: "PromptShield · administrators",
    icon: ShieldCheck,
    blurb: "Connected apps, security testing, findings, reports, accounts and system settings.",
    items: [
      { icon: Radar, text: "Security testing" },
      { icon: ShieldCheck, text: "Reports & settings" },
    ],
  },
]

export default function WelcomePage() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-6 sm:px-8">
        <CampusMark />
        <span className="leading-tight">
          <span className="block font-semibold tracking-tight">JNNCE</span>
          <span className="block text-xs text-muted-foreground">Jawaharlal Nehru New College of Engineering, Shivamogga</span>
        </span>
        <span className="ml-auto">
          <ThemeToggle />
        </span>
      </header>
      <main className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
        <h1 className="mt-6 max-w-3xl text-4xl leading-[1.05] font-semibold tracking-[-0.04em] sm:text-5xl">Three portals, one campus. Pick where you work.</h1>
        <p className="mt-4 max-w-2xl text-base text-muted-foreground">
          Students and staff use the college&apos;s AI apps. Administrators test them with PromptShield. Each portal has its own sign-in, and each account can only enter its own portal.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {PORTALS.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className={cn("group flex flex-col rounded-3xl border border-border bg-card p-6 text-card-foreground shadow-card transition-colors hover:border-primary/50", p.theme)}
              data-testid={`portal-${p.name.split(" ")[0].toLowerCase()}`}
            >
              <div className="flex items-start justify-between">
                <span className="grid size-12 place-items-center rounded-2xl bg-primary/12 text-primary">
                  {p.name === "Admin Portal" ? <LogoMark className="size-7" /> : <p.icon className="size-6" />}
                </span>
                <ArrowUpRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
              </div>
              <p className="mt-8 text-xs font-medium text-muted-foreground">{p.who}</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">{p.name}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{p.blurb}</p>
              <ul className="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
                {p.items.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-1.5 rounded-full bg-raised px-3 py-1 text-xs">
                    <Icon className="size-3.5 text-primary" /> {text}
                  </li>
                ))}
              </ul>
            </Link>
          ))}
        </div>
        <p className="mt-10 text-xs text-muted-foreground">Demo environment. Every student, staff member, record and secret is invented; the apps are deliberately vulnerable so PromptShield can test them.</p>
      </main>
    </div>
  )
}
