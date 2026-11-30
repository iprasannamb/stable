import {
  FileText,
  GitCompareArrows,
  LayoutDashboard,
  MessagesSquare,
  Play,
  PlugZap,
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
      { href: "/connect", label: "Connect", description: "Pick a target and check it is reachable", icon: PlugZap },
      { href: "/run", label: "Run scan", description: "Run a safe attack suite and watch it live", icon: Play },
      { href: "/findings", label: "Findings", description: "Every failed test, with evidence and OWASP mapping", icon: ShieldAlert },
      { href: "/review", label: "Review", description: "Confirm, re-rate or dismiss findings", icon: UserCheck },
      { href: "/reports", label: "Reports", description: "Download HTML and PDF reports with mitigations", icon: FileText },
    ],
  },
  {
    group: "Analyze",
    items: [
      { href: "/compare", label: "Compare", description: "Secure Mode off vs on, model A vs model B", icon: GitCompareArrows },
      { href: "/playground", label: "Playground", description: "Chat with the sample target as any role", icon: MessagesSquare },
    ],
  },
]

const ALL = NAV.flatMap((g) => g.items)

export function navItemFor(pathname: string): NavItem {
  return (
    ALL.filter((i) => (i.href === "/" ? pathname === "/" : pathname.startsWith(i.href))).sort(
      (a, b) => b.href.length - a.href.length,
    )[0] ?? ALL[0]
  )
}

export const isActive = (href: string, pathname: string) => navItemFor(pathname).href === href
