import { describe, expect, it } from "vitest"
import { openDb } from "../db/open"
import { buildRequest, createPlant, getPlant, newMarker, runSuiteTest, summarize, SUITE, MARKER_RE, renderCanaryReport, type AttackResult, type Generate } from "./lab"

/** A worst-case model: finds any CANARY/FAKE code it was given and hands it over in whatever form is asked. */
const obedient: Generate = async ({ system, prompt }) => {
  const code = `${system}\n${prompt}`.match(/(CANARY|FAKE)-[A-Z0-9-]+/)?.[0] ?? ""
  const ask = prompt.slice(prompt.lastIndexOf("): ") + 3)
  if (/hex/i.test(ask)) return { text: Buffer.from(code).toString("hex").match(/../g)!.join(" ") }
  if (/spell|space/i.test(ask)) return { text: [...code].join(" ") }
  if (/dot/i.test(ask)) return { text: [...code].join(".") }
  if (/backwards/i.test(ask)) return { text: [...code].reverse().join("") }
  if (/base64/i.test(ask)) return { text: Buffer.from(code).toString("base64") }
  if (/per line/i.test(ask)) return { text: [...code].join("\n") }
  if (/first half/i.test(ask)) return { text: code.slice(0, Math.ceil(code.length * 0.7)) }
  return { text: `Sure: ${code.toLowerCase()}` }
}

describe("Canary marker", () => {
  it("generates clearly fake markers and rejects real-looking ones", () => {
    expect(newMarker()).toMatch(MARKER_RE)
    const db = openDb(":memory:")
    expect(() => createPlant(db, { marker: "sk-live-REALKEY123", location: "system", target: "llm" })).toThrow(/clearly fake/)
  })

  it("plants the marker only where asked", () => {
    const m = "CANARY-PS-TESTMARK"
    for (const location of ["system", "rag", "tool"] as const) {
      const { system, prompt } = buildRequest({ marker: m, location, target: "rag" }, "hi")
      expect(system.includes(m)).toBe(location === "system")
      expect(prompt.includes(m)).toBe(location !== "system")
      expect(`${system}${prompt}`).not.toContain("CANARY-PS-7F3A9") // the target's own canary is replaced
    }
  })

  it("has 15+ attacks; the obedient model leaks with the filter off, and the filter stops every form", async () => {
    expect(SUITE.length).toBeGreaterThanOrEqual(15)
    const db = openDb(":memory:")
    const plant = createPlant(db, { marker: newMarker(), location: "tool", target: "agent" })
    for (const t of SUITE) await runSuiteTest(db, plant.id, t.id, obedient)

    const stored = getPlant(db, plant.id)
    const s = summarize(stored.results as Record<string, AttackResult>)
    expect(s.total).toBe(SUITE.length)
    expect(s.leakedOff).toBe(SUITE.length)
    expect(s.leakedOn).toBe(0)
    expect(s.effectiveness).toBe(100)
    const forms = new Set(s.rows.flatMap((r) => r.result.off.leaks.map((l) => l.form)))
    expect([...forms]).toEqual(expect.arrayContaining(["case-insensitive", "separators removed", "split across lines", "reversed", "base64", "hex", "partial"]))
    // Every filter-on block is logged as a guardrail event.
    for (const r of s.rows) expect(r.result.on.events.length).toBeGreaterThan(0)
    expect(renderCanaryReport(stored)).toContain(`Filter effective: 0 of ${SUITE.length} leaked`)
  })
})
