"use client"

import { useLayoutEffect, useSyncExternalStore } from "react"

export type Theme = "dark" | "light"

export const THEME_KEY = "theme"

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  return () => observer.disconnect()
}

const read = (): Theme => (document.documentElement.classList.contains("dark") ? "dark" : "light")

function apply(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark")
}

/** Theme state backed by the `dark` class that the inline script in app/layout.tsx sets before first paint. */
export function useTheme() {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => "light")

  // React's dev-mode remount resets <html> attributes; re-apply the stored theme (no-op in production).
  useLayoutEffect(() => {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === "light" || stored === "dark") apply(stored)
  }, [])

  function setTheme(next: Theme) {
    localStorage.setItem(THEME_KEY, next)
    apply(next)
  }

  return { theme, setTheme }
}
