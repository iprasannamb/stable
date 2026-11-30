"use client"

import { usePathname } from "next/navigation"
import { navItemFor } from "./nav"

export function PageTitle() {
  const item = navItemFor(usePathname())
  return (
    <div className="min-w-0">
      <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">{item.label}</h1>
      <p className="hidden truncate text-sm text-muted-foreground sm:block">{item.description}</p>
    </div>
  )
}
