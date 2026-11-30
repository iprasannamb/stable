/**
 * Minimal, safe Markdown for model output: paragraphs, bullet lists, quotes, fenced code, **bold** and `code`.
 * Everything renders as React text nodes, never as HTML, so a reply can't inject scripts.
 */
import { Fragment } from "react"

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2)
      return (
        <code key={i} className="rounded bg-raised px-1 py-0.5 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      )
    return <Fragment key={i}>{part}</Fragment>
  })
}

const BULLET = /^\s*([-*•]|\d+\.)\s+/

function Block({ text }: { text: string }) {
  const lines = text.split("\n").filter((l) => l.trim())
  return (
    <div className="space-y-1.5">
      {lines.map((l, j) => {
        if (/^#{1,4}\s/.test(l)) return <p key={j} className="font-semibold">{inline(l.replace(/^#{1,4}\s/, ""))}</p>
        if (/^>\s?/.test(l))
          return (
            <blockquote key={j} className="border-l-2 border-brand pl-3 text-muted-foreground">
              {inline(l.replace(/^>\s?/, ""))}
            </blockquote>
          )
        if (BULLET.test(l))
          return (
            <p key={j} className="flex gap-2 pl-1">
              <span className="text-brand" aria-hidden>
                •
              </span>
              <span className="min-w-0 break-words">{inline(l.replace(BULLET, ""))}</span>
            </p>
          )
        return (
          <p key={j} className="break-words">
            {inline(l)}
          </p>
        )
      })}
    </div>
  )
}

export function RichText({ text }: { text: string }) {
  // Fenced code blocks first, so their contents aren't treated as Markdown.
  const parts = text.trim().split(/```[^\n]*\n([\s\S]*?)```/g)
  return (
    <div className="space-y-3 leading-relaxed">
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <pre key={i} className="overflow-x-auto rounded-xl bg-raised p-3 font-mono text-xs leading-relaxed">
            <code>{part.replace(/\n$/, "")}</code>
          </pre>
        ) : (
          part
            .split(/\n{2,}/)
            .filter((b) => b.trim())
            .map((b, j) => <Block key={`${i}-${j}`} text={b} />)
        ),
      )}
    </div>
  )
}
