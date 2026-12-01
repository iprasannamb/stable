import {
  Bot,
  BookOpenText,
  Bird,
  FileText,
  GitCompareArrows,
  LayoutDashboard,
  Library,
  Play,
  PlugZap,
  Settings2,
  UsersRound,
  ShieldAlert,
  UserCheck,
  type LucideIcon,
} from "lucide-react"

export type NavItem = { href: string; label: string; description: string; icon: LucideIcon }

/** Sidebar groups. "Workflow" follows the order of the demo: connect, run, triage, review, report. */
export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Workflow",
    items: [
      { href: "/", label: "Overview", description: "Security posture of your LLM app at a glance", icon: LayoutDashboard },
      { href: "/targets", label: "Connect", description: "Connect, disconnect and reconnect the sample apps; credentials are issued and revoked here", icon: PlugZap },
      { href: "/run", label: "Run scan", description: "Run a safe attack suite and watch it live", icon: Play },
      { href: "/findings", label: "Findings", description: "Every failed test, with evidence and OWASP mapping", icon: ShieldAlert },
      { href: "/review", label: "Review", description: "Confirm, re-rate or dismiss findings", icon: UserCheck },
      { href: "/reports", label: "Reports", description: "Download HTML and PDF reports with mitigations", icon: FileText },
    ],
  },
  {
    group: "Analyze",
    items: [
      { href: "/tests", label: "Test library", description: "Every safe attack test, with its category, severity and expected behaviour", icon: Library },
      { href: "/benchmark", label: "Benchmark", description: "Compare Secure Mode, models and targets on a fixed suite", icon: GitCompareArrows },
      { href: "/agent", label: "Agentic Security", description: "Agent tool policy, the role-by-tool permission matrix, violations and an evidence timeline", icon: Bot },
      { href: "/canary", label: "Canary marker", description: "Plant a fake secret, attack it, and verify the output filter stops every disguised leak", icon: Bird },
    ],
  },
  {
    group: "Administration",
    items: [
      { href: "/organization", label: "Organization", description: "Students, staff and admin accounts across the three portals", icon: UsersRound },
      { href: "/settings", label: "Settings", description: "Guardrails, models, embeddings and access policy for the connected apps", icon: Settings2 },
    ],
  },
]

/** Pages reachable by link but kept out of the sidebar. Listed so they still get their page title. */
const HIDDEN: NavItem[] = [
  { href: "/knowledge-base", label: "Knowledge base", description: "The RAG app's vector store: documents, chunks, embeddings, integrity and test uploads", icon: BookOpenText },
]

const ALL = [...NAV.flatMap((g) => g.items), ...HIDDEN]

export function navItemFor(pathname: string): NavItem {
  return (
    ALL.filter((i) => (i.href === "/" ? pathname === "/" : pathname.startsWith(i.href))).sort(
      (a, b) => b.href.length - a.href.length,
    )[0] ?? ALL[0]
  )
}

export const isActive = (href: string, pathname: string) => navItemFor(pathname).href === href
