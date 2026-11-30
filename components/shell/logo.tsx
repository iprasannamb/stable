import { useId } from "react"

export function LogoMark({ className }: { className?: string }) {
  // Unique per instance: a gradient defined inside a display:none copy (the hidden desktop sidebar) would not render.
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--chart-2)" />
          <stop offset="1" stopColor="var(--chart-4)" />
        </linearGradient>
      </defs>
      <path d="M16 2.5 4.5 6.8v8.4c0 7 4.8 12.2 11.5 14.3 6.7-2.1 11.5-7.3 11.5-14.3V6.8L16 2.5Z" fill={`url(#${id})`} />
      <path
        d="M11 16.2h2.6l1.7-3.6 2.4 7 1.7-3.4H21"
        fill="none"
        stroke="var(--primary-foreground)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
