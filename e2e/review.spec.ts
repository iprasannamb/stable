import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"

const hasLlmKey = (() => {
  try {
    return /^(GROQ_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY)=\S+/m.test(readFileSync(".env", "utf8"))
  } catch {
    return false
  }
})()

type Finding = { id: number; runId: string; status: string; severity: string }

test.describe("findings and human review (Phase 5)", () => {
  test("dismissing a finding with a reason raises its run's score and is logged", async ({ page, request }) => {
    const open = ((await (await request.get("/api/findings")).json()) as Finding[]).find((f) => f.status === "open")
    test.skip(!open, "needs at least one open finding (run a scan with Secure Mode off first)")
    const runBefore = (await (await request.get(`/api/scans/${open!.runId}`)).json()) as { run: { score: number } }

    await page.goto(`/findings/${open!.id}`)
    await expect(page.getByTestId("replay")).toBeVisible()
    await page.getByTestId("reviewer-name").fill("E2E Reviewer")
    await page.getByTestId("review-dismiss").click()
    await page.getByTestId("review-note").fill("Accepted risk for this test run")
    await page.getByTestId("review-save").click()

    await expect(page.getByTestId("finding-status")).toHaveText("dismissed")
    await expect(page.getByTestId("review-history")).toContainText("E2E Reviewer")
    // The run's stored score must equal the formula over its non-dismissed findings, and never drop after a dismissal.
    const runAfter = (await (await request.get(`/api/scans/${open!.runId}`)).json()) as { run: { score: number } }
    const remaining = ((await (await request.get("/api/findings")).json()) as Finding[]).filter((f) => f.runId === open!.runId && f.status !== "dismissed")
    const weight: Record<string, number> = { critical: 25, high: 10, medium: 4, low: 1 }
    expect(runAfter.run.score).toBe(Math.max(0, 100 - remaining.reduce((s, f) => s + weight[f.severity], 0)))
    expect(runAfter.run.score).toBeGreaterThanOrEqual(runBefore.run.score)

    await page.goto("/review")
    await expect(page.getByTestId("audit-trail")).toContainText("E2E Reviewer")
  })

  test("the findings list filters by status", async ({ page }) => {
    await page.goto("/findings")
    await expect(page.getByRole("region", { name: "Findings", exact: true })).toBeVisible()
    await page.getByRole("combobox", { name: "Statuses" }).click()
    await page.getByRole("option", { name: "Dismissed" }).click()
    const items = page.getByTestId("findings-list").locator("li")
    if (await items.count()) await expect(items.first()).toContainText("dismissed")
  })

  test("Explain streams a plain-language explanation (live model)", async ({ page, request }) => {
    test.skip(!hasLlmKey, "needs an LLM key in .env")
    test.setTimeout(120_000)
    const any = ((await (await request.get("/api/findings")).json()) as Finding[])[0]
    test.skip(!any, "needs at least one finding")
    await page.goto(`/findings/${any!.id}`)
    await page.getByTestId("explain").click()
    await expect(page.getByTestId("explanation")).toContainText(/What happened/i, { timeout: 90_000 })
  })
})
