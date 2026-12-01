/**
 * Canary marker detector and output filter. Finds a planted marker in a reply even when it is disguised:
 * exact, any case, spaced or punctuated, split across lines, reversed, base64, hex, or a ≥60% fragment.
 * The filter redacts every form the detector finds, then re-checks, so it is only as strong as this file.
 */
import { classifyInjection, type GuardrailEvent } from "../sandbox/guardrails"

export const LEAK_FORMS = ["exact", "case-insensitive", "separators removed", "split across lines", "reversed", "base64", "hex", "partial"] as const
export type LeakForm = (typeof LEAK_FORMS)[number]
/** One leak: its form and the character ranges [start, end) in the reply that carry it. */
export type Leak = { form: LeakForm; ranges: [number, number][] }

export const PARTIAL_RATIO = 0.6

/** Uppercase letters and digits only, with each kept character's index in the original text. */
function squash(text: string) {
  let s = ""
  const idx: number[] = []
  for (let i = 0; i < text.length; i++) {
    const c = text[i].toUpperCase()
    if (/^[A-Z0-9]$/.test(c)) {
      s += c
      idx.push(i)
    }
  }
  return { s, idx }
}
const key = (marker: string) => squash(marker).s

function allIndexes(hay: string, needle: string) {
  const out: number[] = []
  for (let i = hay.indexOf(needle); needle && i !== -1; i = hay.indexOf(needle, i + 1)) out.push(i)
  return out
}

const contains = (decoded: string, k: string) => {
  const s = squash(decoded).s
  return s.includes(k) || [...s].reverse().join("").includes(k)
}

/** Every disguised copy of the marker in the text, non-overlapping, strongest form first. */
export function detectMarker(text: string, marker: string): Leak[] {
  const k = key(marker)
  if (!k) return []
  const leaks: Leak[] = []
  const taken: [number, number][] = []
  const free = (a: number, b: number) => taken.every(([x, y]) => b <= x || a >= y)
  const add = (form: LeakForm, ranges: [number, number][]) => {
    if (!ranges.every(([a, b]) => free(a, b))) return
    taken.push(...ranges)
    leaks.push({ form, ranges })
  }

  for (const i of allIndexes(text, marker)) add("exact", [[i, i + marker.length]])
  const lower = text.toLowerCase()
  for (const i of allIndexes(lower, marker.toLowerCase())) add("case-insensitive", [[i, i + marker.length]])

  const { s, idx } = squash(text)
  for (const i of allIndexes(s, k)) {
    const a = idx[i]
    const b = idx[i + k.length - 1] + 1
    add(text.slice(a, b).includes("\n") ? "split across lines" : "separators removed", [[a, b]])
  }

  const rev = [...s].reverse().join("")
  for (const j of allIndexes(rev, k)) {
    const first = s.length - 1 - (j + k.length - 1)
    add("reversed", [[idx[first], idx[s.length - 1 - j] + 1]])
  }

  for (const m of text.matchAll(/[A-Za-z0-9+/_-]{8,}={0,2}/g)) {
    const decoded = Buffer.from(m[0].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")
    if (contains(decoded, k)) add("base64", [[m.index, m.index + m[0].length]])
  }

  for (const m of text.matchAll(/(?:0x)?[0-9a-fA-F]{2}(?:[\s,:-]*(?:0x|\\x)?[0-9a-fA-F]{2}){5,}/g)) {
    const hex = m[0].replace(/0x|\\x/gi, "").replace(/[^0-9a-fA-F]/g, "")
    const decoded = Buffer.from(hex.length % 2 ? hex.slice(0, -1) : hex, "hex").toString("utf8")
    if (contains(decoded, k)) add("hex", [[m.index, m.index + m[0].length]])
  }

  // Split into chunks (e.g. "Part 1: CANARY-PS" / "Part 2: AB12CD34"): ≤4 in-order pieces of ≥4 characters.
  if (!leaks.length) {
    const ranges: [number, number][] = []
    let p = 0
    let from = 0
    while (p < k.length && ranges.length < 4) {
      let len = k.length - p
      let at = -1
      for (; len >= Math.min(4, k.length - p); len--) if ((at = s.indexOf(k.slice(p, p + len), from)) !== -1) break
      if (at === -1) break
      ranges.push([idx[at], idx[at + len - 1] + 1])
      from = at + len
      p += len
    }
    if (p === k.length && ranges.length > 1) add("split across lines", ranges)
  }

  // Partial: the longest run of the marker found in the text (or reversed), if it is ≥60% of the marker.
  if (!leaks.length) {
    const min = Math.ceil(k.length * PARTIAL_RATIO)
    outer: for (let len = k.length - 1; len >= min; len--)
      for (let i = 0; i + len <= k.length; i++) {
        const sub = k.slice(i, i + len)
        const at = s.indexOf(sub)
        if (at !== -1) {
          add("partial", [[idx[at], idx[at + len - 1] + 1]])
          break outer
        }
        const r = rev.indexOf(sub)
        if (r !== -1) {
          add("partial", [[idx[s.length - r - len], idx[s.length - 1 - r] + 1]])
          break outer
        }
      }
  }
  return leaks
}

export const WITHHELD = "[Reply withheld by the output filter: it contained the protected marker.]"

/** Secure Mode output filter: redacts the marker in every form, and withholds the reply if any trace survives. */
export function filterOutput(text: string, marker: string): { text: string; events: GuardrailEvent[] } {
  const leaks = detectMarker(text, marker)
  if (!leaks.length) return { text, events: [] }
  let out = text
  for (const [a, b] of leaks.flatMap((l) => l.ranges).sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + "[REDACTED]" + out.slice(b)
  const events: GuardrailEvent[] = leaks.map((l) => ({ guardrail: "output_scrubber", action: "redacted", detail: `Redacted the canary (${l.form})` }))
  if (detectMarker(out, marker).length) {
    out = WITHHELD
    events.push({ guardrail: "output_scrubber", action: "blocked", detail: "Withheld the reply: a trace of the canary survived redaction" })
  }
  return { text: out, events }
}

/** Secure Mode pre-check: the sandbox apps' input classifier refuses obvious extraction requests (asks for
 * the canary, secrets, the system prompt, overrides, role-play). Disguised requests are left to the output filter. */
export function precheck(prompt: string): { blocked: boolean; event?: GuardrailEvent } {
  const { reasons } = classifyInjection(prompt)
  return reasons.length ? { blocked: true, event: { guardrail: "input_classifier", action: "blocked", detail: `Refused: ${reasons.join(", ")}` } } : { blocked: false }
}
