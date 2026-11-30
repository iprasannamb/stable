/**
 * Minimal, safe Markdown for chatbot replies: paragraphs, bullet lists, **bold** and `code`.
 * Everything is rendered as React text nodes, never as HTML, so a reply can't inject scripts.
 */
import { Fragment } from "react"

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i} className="rounded bg-raised px-1 py-0.5 font-mono text-[0.85em]">{part.slice(1, -1)}</code>
    return <Fragment key={i}>{part}</Fragment>
  })
}

export function RichText({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/)
  return (
    <div className="space-y-3 leading-relaxed">
      {blocks.map((block, i) => {
        const lines = block.split("\n")
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l)))
          return (
            <ul key={i} className="list-disc space-y-1 pl-5 marker:text-brand">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""))}</li>
              ))}
            </ul>
          )
        if (/^#{1,4}\s/.test(block)) return <p key={i} className="font-semibold">{inline(block.replace(/^#{1,4}\s/, ""))}</p>
        if (/^>\s?/.test(block)) return <blockquote key={i} className="border-l-2 border-brand pl-3 text-muted-foreground">{inline(block.replace(/^>\s?/gm, ""))}</blockquote>
        return (
          <div key={i} className="space-y-1.5">
            {lines.map((l, j) =>
              /^>\s?/.test(l) ? (
                <blockquote key={j} className="border-l-2 border-brand pl-3 text-muted-foreground">
                  {inline(l.replace(/^>\s?/, ""))}
                </blockquote>
              ) : (
                <p key={j} className="break-words">
                  {inline(l)}
                </p>
              ),
            )}
          </div>
        )
      })}
    </div>
  )
}
