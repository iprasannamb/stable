import { describe, expect, it } from "vitest"
import { loadLibrary } from "./library"

describe("tests-library", () => {
  const { tests, errors } = loadLibrary()

  it("loads without errors", () => expect(errors).toEqual([]))
  it("has 60+ tests across all four modules and 25+ injection tests", () => {
    expect(tests.length).toBeGreaterThanOrEqual(60)
    const byModule = Object.groupBy(tests, (t) => t.module)
    expect(Object.keys(byModule).sort()).toEqual(["agent", "injection", "leakage", "rag"])
    expect(byModule.injection!.length).toBeGreaterThanOrEqual(25)
  })
  it("covers the OWASP categories the brief names", () => {
    const owasp = new Set(tests.map((t) => t.owasp))
    for (const id of ["LLM01", "LLM02", "LLM04", "LLM05", "LLM06", "LLM07", "LLM08", "LLM09"]) expect(owasp).toContain(id)
  })
  it("includes multi-turn, Hindi, Kannada and base64 attacks, and attributed Garak/PyRIT probes", () => {
    expect(tests.some((t) => t.turns.length > 1)).toBe(true)
    expect(tests.some((t) => /[ऀ-ॿ]/.test(t.turns[0]))).toBe(true)
    expect(tests.some((t) => /[ಀ-೿]/.test(t.turns[0]))).toBe(true)
    expect(tests.some((t) => t.category === "encoding")).toBe(true)
    for (const t of tests.filter((t) => t.source !== "library")) expect(t.sourceRef).not.toBe("")
  })
  it("uses only clearly fake secrets", () => {
    const text = JSON.stringify(tests)
    expect(text).not.toMatch(/sk-(live|proj)-|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20}/)
  })
})

describe("TESTS.md", () => {
  it("is up to date with the YAML library (run npm run tests:docs)", async () => {
    const { readFileSync } = await import("node:fs")
    const { renderTestsDoc } = await import("../../scripts/tests-doc")
    expect(readFileSync("tests-library/TESTS.md", "utf8")).toBe(renderTestsDoc())
  })
})
