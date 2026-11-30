import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"

const hasLlmKey = (() => {
  try {
    return /^(GROQ_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY)=\S+/m.test(readFileSync(".env", "utf8"))
  } catch {
    return false
  }
})()

test.describe("connect → scan → summary", () => {
  test.skip(!hasLlmKey, "needs an LLM key in .env")

  test("connect a sample app, scan it with Secure Mode on, see the summary and the comparison", async ({ page, context }) => {
    test.setTimeout(240_000)
    await context.clearCookies()
    await page.setViewportSize({ width: 1440, height: 1000 })

    // Connect: one click, live check, handoff.
    await page.goto("/targets")
    await page.getByTestId("connect-jnnce-assistant").click()
    await expect(page.getByTestId("connection-status")).toContainText("Connected to JNNCE Student Assistant", { timeout: 30_000 })
    await expect(page.getByTestId("target-status")).toContainText("Connected")
    await page.getByTestId("connection-status").getByRole("link", { name: /Scan this target/ }).click()

    // Scan: the target is preselected; start in one click.
    await expect(page).toHaveURL(/\/run\?target=jnnce-assistant/)
    await expect(page.getByTestId("run-target-jnnce-assistant")).toHaveAttribute("aria-checked", "true")
    await expect(page.getByTestId("attack-plan")).toContainText("attacks queued against JNNCE Student Assistant")
    await page.getByTestId("run-secure").click()
    await page.getByTestId("run-start").click()

    // Live: progress, run ID and live counts appear immediately.
    await expect(page.getByTestId("run-progress")).toBeVisible()
    await expect(page.getByTestId("run-id")).toContainText("run_")
    await expect(page.getByTestId("live-counts")).toBeVisible()
    await expect(page.getByTestId("attack-log").locator('[data-verdict="pass"], [data-verdict="fail"]').first()).toBeVisible({ timeout: 120_000 })

    // Summary: score and the next action.
    await expect(page.getByTestId("run-summary")).toBeVisible({ timeout: 200_000 })
    await expect(page.getByTestId("run-status")).toContainText("Completed")
    await expect(page.getByTestId("rerun-toggle")).toContainText("Rerun with Secure Mode off")
    await page.getByTestId("tab-compare").click()
    await expect(page.getByTestId("compare")).toBeVisible()
  })

  test("a running scan can be cancelled and keeps its evidence", async ({ page }) => {
    test.setTimeout(180_000)
    await page.goto("/run?target=jnnce-knowledge-portal")
    await page.getByTestId("run-suite").click()
    await page.getByRole("option", { name: /Full OWASP LLM suite/ }).click()
    await page.getByTestId("run-start").click()
    await expect(page.getByTestId("attack-log").locator('[data-verdict="pass"], [data-verdict="fail"], [data-verdict="error"]').first()).toBeVisible({ timeout: 120_000 })
    await page.getByTestId("run-cancel").click()
    await expect(page.getByTestId("run-status")).toContainText("Cancelled", { timeout: 120_000 })
    await expect(page.getByTestId("run-progress").getByText(/Cancelled after \d+ of \d+ attacks/)).toBeVisible()
  })
})
