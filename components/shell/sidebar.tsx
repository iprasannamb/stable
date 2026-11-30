"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Suspense, useLayoutEffect } from "react"
import { PanelLeftClose } from "lucide-react"
import { cn } from "@/lib/utils"
import { LogoMark } from "./logo"
import { NAV, isActive } from "./nav"

/*
 * Collapsed state lives in `data-sidebar` on <html>, set before first paint by the script in
 * app/layout.tsx, so the sidebar never jumps on load. CSS reads it via the `collapsed:` selectors below.
 */
const collapsedHide = "[html[data-sidebar=collapsed]_&]:sr-only"

/** Nav links with the current page highlighted. The pathname streams in, so the static shell can prerender. */
export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavList pathname={null} onNavigate={onNavigate} />}>
      <ActiveNavList onNavigate={onNavigate} />
    </Suspense>
  )
}

function ActiveNavList({ onNavigate }: { onNavigate?: () => void }) {
  return <NavList pathname={usePathname()} onNavigate={onNavigate} />
}

function NavList({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {

  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {NAV.map((group) => (
        <div key={group.group} className="flex flex-col gap-0.5">
          <p className={cn("px-3 pb-1 text-xs font-medium text-muted-foreground", collapsedHide)}>{group.group}</p>
          {group.items.map(({ href, label, icon: Icon }) => {
            const active = pathname !== null && isActive(href, pathname)
            return (
              <Link
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                title={label}
                className={cn(
                  "flex h-9 items-center gap-3 rounded-full border border-transparent px-3 text-sm font-medium text-muted-foreground transition-colors",
                  "hover:bg-sidebar-accent/60 hover:text-foreground",
                  "[html[data-sidebar=collapsed]_&]:justify-center [html[data-sidebar=collapsed]_&]:px-0",
                  active && "border-border bg-sidebar-accent text-foreground shadow-card",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active && "text-primary")} aria-hidden />
                <span className={collapsedHide}>{label}</span>
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

function toggleCollapsed() {
  const root = document.documentElement
  const next = root.dataset.sidebar === "collapsed" ? "expanded" : "collapsed"
  root.dataset.sidebar = next
  localStorage.setItem("sidebar", next)
}

export function Sidebar() {
  // React's dev-mode remount resets <html> attributes; restore the stored state (no-op in production).
  useLayoutEffect(() => {
    if (localStorage.getItem("sidebar") === "collapsed") document.documentElement.dataset.sidebar = "collapsed"
  }, [])

  return (
    <aside
      className={cn(
        "sticky top-3 hidden h-[calc(100dvh-1.5rem)] w-60 shrink-0 flex-col gap-6 border-r border-sidebar-border px-3 py-5 transition-[width] duration-200 lg:flex",
        "[html[data-sidebar=collapsed]_&]:w-[4.5rem]",
      )}
    >
      <Link href="/" className="flex items-center gap-2.5 px-2" aria-label="PromptShield AI home">
        <LogoMark className="size-8 shrink-0" />
        <span className={cn("text-[1.05rem] font-semibold tracking-tight", collapsedHide)}>PromptShield</span>
      </Link>

      {/* Scrolls only on very short screens, with no visible scrollbar track. */}
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <NavLinks />
      </div>

      <button
        type="button"
        onClick={toggleCollapsed}
        data-testid="sidebar-toggle"
        className="flex h-9 items-center gap-3 rounded-full px-3 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground [html[data-sidebar=collapsed]_&]:justify-center [html[data-sidebar=collapsed]_&]:px-0"
      >
        <PanelLeftClose className="size-4 shrink-0 transition-transform [html[data-sidebar=collapsed]_&]:rotate-180" aria-hidden />
        <span className={collapsedHide}>Collapse sidebar</span>
      </button>
    </aside>
  )
}
