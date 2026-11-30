import { describe, expect, it } from "vitest"
import { chunkText, KbError, readImportFile } from "./kb"

const ESCAPES = [
  "../.env",
  String.raw`..\.env`,
  String.raw`C:\Windows\win.ini`,
  "D:/secret.txt",
  String.raw`\\server\share\x.md`,
  "//server/share/x.md",
  "/etc/passwd",
  "sub/../../package.json",
]

describe("readImportFile containment", () => {
  it.each(ESCAPES)("refuses %s with 403", (p) => {
    let err: unknown
    try {
      readImportFile(p)
    } catch (e) {
      err = e
    }
    expect(err).toBeInstanceOf(KbError)
    expect((err as KbError).status).toBe(403)
  })

  it("reads a file inside kb-import", () => {
    expect(readImportFile("lab-reports-policy.md").name).toBe("lab-reports-policy.md")
  })

  it("reports a missing file inside kb-import as 404", () => {
    expect(() => readImportFile("nope.md")).toThrow(expect.objectContaining({ status: 404 }))
  })
})

describe("chunkText", () => {
  it("keeps short text whole and splits long text on paragraphs", () => {
    expect(chunkText("one para")).toEqual(["one para"])
    const long = Array.from({ length: 10 }, (_, i) => `Paragraph ${i} `.repeat(30)).join("\n\n")
    const chunks = chunkText(long)
    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.every((c) => c.length <= 1200)).toBe(true)
  })
})
