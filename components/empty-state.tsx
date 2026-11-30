import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

type Props = {
  icon: LucideIcon
  title: string
  children: React.ReactNode
  action?: { href: string; label: string }
}

export function EmptyState({ icon: Icon, title, children, action }: Props) {
  return (
    <section className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card px-6 py-16 text-center shadow-card">
      <span className="grid size-12 place-items-center rounded-full bg-primary/12 text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="max-w-md space-y-1.5">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
      {action && (
        <Button asChild className="rounded-full px-4">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      )}
    </section>
  )
}
