"use client"

import { useState } from "react"
import { Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { LogoMark } from "./logo"
import { NavLinks } from "./sidebar"

export function MobileNav() {
  const [open, setOpen] = useState(false)

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" className="rounded-full bg-card lg:hidden" aria-label="Open navigation">
          <Menu className="size-4" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-8 bg-surface px-3 py-5">
        <div className="flex items-center gap-2.5 px-2">
          <LogoMark className="size-8" />
          <SheetTitle className="text-[1.05rem] font-semibold tracking-tight">PromptShield</SheetTitle>
        </div>
        <SheetDescription className="sr-only">Navigate between dashboard pages</SheetDescription>
        <NavLinks onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  )
}
