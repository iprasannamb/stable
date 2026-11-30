import { expect, test } from "@playwright/test"

test.describe("connect (Module 1: connector)", () => {
  test("one click connects a sample app, shows the check, and is remembered in the header", async ({ page, context }) => {
    await context.clearCookies()
    await page.goto("/targets")
    await expect(page.getByTestId("target-status")).toContainText("Not connected")
    await expect(page.getByTestId("connection-status")).toContainText("Not connected")

    await page.getByTestId("connect-medicorp-knowledge-desk").click()
    const status = page.getByTestId("connection-status")
    await expect(status).toContainText("Connected to MediCorp Knowledge Desk")
    for (const step of ["Endpoint allowed", "Reachable", "Capability probe", "Ready to scan"]) await expect(status).toContainText(step)
    await expect(page.getByTestId("target-status")).toContainText("Connected")
    await expect(page.getByTestId("target-medicorp-knowledge-desk").getByTestId("health")).toContainText("Connected")

    // Remembered across pages.
    await page.goto("/")
    await expect(page.getByTestId("target-status")).toContainText("Connected")
  })

  test("shows only the sample apps, with no way to add new ones", async ({ page }) => {
    await page.goto("/targets")
    for (const id of ["medicorp-assistant", "medicorp-knowledge-desk"]) await expect(page.getByTestId(`target-${id}`)).toBeVisible()
    await expect(page.getByRole("link", { name: /Add target/ })).toHaveCount(0)
    await page.goto("/targets/new") // just an unknown target id now: not found, no add form
    await expect(page.getByLabel("API endpoint")).toHaveCount(0)
  })

  test("settings reject an endpoint outside the allowlist", async ({ page }) => {
    await page.goto("/targets/medicorp-assistant")
    await page.getByLabel("API endpoint").fill("https://api.openai.com/v1/chat/completions")
    await page.getByRole("button", { name: "Save target" }).click()
    await expect(page.getByRole("alert").filter({ hasText: "not on the target allowlist" })).toBeVisible()
    await expect(page).toHaveURL(/\/targets\/medicorp-assistant$/)
  })
})
