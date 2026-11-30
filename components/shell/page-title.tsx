"use client"

import { usePathname } from "next/navigation"
import { Suspense } from "react"
import { navItemFor } from "./nav"

function Title() {
  const item = navItemFor(usePathname())
  return (
    <div className="min-w-0">
      <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">{item.label}</h1>
      <p className="hidden truncate text-sm text-muted-foreground sm:block">{item.description}</p>
    </div>
  )
}

/** Page heading from the nav config. The pathname streams in, so the static shell can prerender. */
export function PageTitle() {
  return (
    <Suspense fallback={<div className="h-12 w-48 min-w-0" aria-hidden />}>
      <Title />
    </Suspense>
  )
}
