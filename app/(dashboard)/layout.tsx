import { Suspense } from "react"
import { MobileNav } from "@/components/shell/mobile-nav"
import { PageTitle } from "@/components/shell/page-title"
import { Sidebar } from "@/components/shell/sidebar"
import { TargetStatus, TargetStatusSkeleton } from "@/components/shell/target-status"
import { UserMenu } from "@/components/shell/user-menu"
import { ThemeToggle } from "@/components/theme-toggle"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"

/** The Admin Portal (PromptShield). Every page behind it needs a live admin session. */
export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="lg:p-3">
      {/* The reference's floating black frame on a glowing canvas */}
      <div className="flex min-h-dvh bg-surface lg:min-h-[calc(100dvh-1.5rem)] lg:rounded-[1.75rem] lg:border lg:border-border">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-3 px-4 pt-4 pb-2 sm:px-6 sm:pt-5 lg:px-8">
            <MobileNav />
            <PageTitle />
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <Suspense fallback={<TargetStatusSkeleton />}>
                <TargetStatus />
              </Suspense>
              <ThemeToggle />
              <Suspense fallback={<Skeleton className="h-9 w-9 rounded-full sm:w-36" />}>
                <AdminMenu />
              </Suspense>
            </div>
          </header>
          <main id="main" className="flex-1 px-4 pt-4 pb-8 sm:px-6 lg:px-8">
            <Suspense fallback={<Skeleton className="h-96 rounded-2xl bg-card" aria-label="Checking your session" />}>
              <AdminGate>{children}</AdminGate>
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  )
}

/** Verifies the admin session against the database (the proxy only checked the cookie signature). */
async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireUser("admin")
  return children
}

async function AdminMenu() {
  const user = await requireUser("admin")
  return <UserMenu user={user} portal="admin" />
}
