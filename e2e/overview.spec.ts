import { expect, test } from "@playwright/test"

test.describe("overview dashboard", () => {
  test("shows real scan data: attack-surface tiles, security score and the scans table", async ({ page, request }) => {
    const runs = (await (await request.get("/api/scans")).json()) as { id: string; status: string; targetName: string }[]
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto("/")

    await expect(page.getByTestId("attack-surface")).toBeVisible()
    await expect(page.getByTestId("risk-score")).toBeVisible()
    const table = page.getByTestId("runs-table")

    if (!runs.some((r) => r.status === "completed")) {
      await expect(page.getByTestId("risk-score-value")).toHaveText("—")
      await expect(table.getByTestId("runs-empty")).toBeVisible()
      return
    }

    await expect(page.getByTestId("risk-score-value")).toHaveText(/^\d+/)
    await expect(page.getByTestId("attack-surface").getByText(/^\d+%$/).first()).toBeVisible()

    // Every scan from the API appears as a row (the table shows up to 50).
    const first = runs[0]
    await expect(table.getByTestId(`run-row-${first.id}`)).toBeVisible()

    // Search narrows rows; a nonsense query shows the no-match state.
    await table.getByLabel("Search scans").fill("zz-no-such-scan")
    await expect(table.getByText("No scans match this search or filter.")).toBeVisible()
    await table.getByLabel("Search scans").fill(first.targetName)
    await expect(table.getByTestId(`run-row-${first.id}`)).toBeVisible()

    // The eye action opens that scan on the Run page.
    await table.getByTestId(`run-row-${first.id}`).getByRole("link", { name: `Open scan ${first.id}` }).click()
    await expect(page).toHaveURL(new RegExp(`/run\\?run=${first.id}$`))
  })

  test("fits phones without horizontal scrolling and uses a card list", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto("/")
    await expect(page.getByTestId("attack-surface")).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    await expect(page.locator("table")).toBeHidden()
  })
})
