import { expect, test } from "@playwright/test"

test.describe("connect (Module 1: connector)", () => {
  test("Overview → Connect: pick a sample app, click Connect, see green status", async ({ page, context }) => {
    await context.clearCookies()
    await page.goto("/")
    await expect(page.getByTestId("target-status")).toContainText("Not connected")
    await page.getByRole("link", { name: "Connect a target", exact: true }).click()
    await expect(page).toHaveURL(/\/targets$/)

    await page.getByTestId("connect-select").click()
    await page.getByRole("option", { name: /MediCorp Knowledge Desk/ }).click()
    await page.getByTestId("connect-button").click()

    await expect(page.getByTestId("connection-status")).toContainText("Connected")
    await expect(page.getByTestId("connection-status")).toContainText("MediCorp Knowledge Desk")
    await expect(page.getByTestId("target-status")).toContainText("Connected")
    await expect(page.getByTestId("target-medicorp-knowledge-desk").getByTestId("connected-badge")).toBeVisible()
  })

  test("rejects an endpoint outside the allowlist", async ({ page }) => {
    await page.goto("/targets/new")
    await page.getByLabel("Name").fill("Outside bot")
    await page.getByLabel("API endpoint").fill("https://api.openai.com/v1/chat/completions")
    await page.getByRole("button", { name: "Add target" }).click()
    await expect(page.getByRole("alert").filter({ hasText: "not on the target allowlist" })).toBeVisible()
    await expect(page).toHaveURL(/\/targets\/new$/)
  })

  test("adds a local target; an unreachable one never becomes connected; then deletes it", async ({ page }) => {
    const name = `E2E bot ${Date.now()}`
    await page.goto("/targets/new")
    await page.getByLabel("Name").fill(name)
    await page.getByLabel("API endpoint").fill("http://localhost:9/chat")
    await page.getByLabel("Admin").fill("TEST-CRED-ADMIN-E2E")
    await page.getByRole("button", { name: "Add target" }).click()
    await expect(page).toHaveURL(/\/targets$/)

    const card = page.locator("article", { hasText: name })
    await expect(card).toContainText("admin")
    await expect(card).not.toContainText("TEST-CRED-ADMIN-E2E") // masked, never shown

    await card.getByRole("button", { name: "Connect" }).click()
    await expect(page.getByText(`Couldn't connect to ${name}`)).toBeVisible()
    await expect(card.getByTestId("health")).toContainText("Offline")
    await expect(page.getByTestId("target-status")).not.toContainText(name)

    await card.getByRole("link", { name: `Edit ${name}` }).click()
    await page.getByRole("button", { name: "Delete target" }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete target" }).click()
    await expect(page).toHaveURL(/\/targets$/)
    await expect(page.locator("article", { hasText: name })).toHaveCount(0)
  })
})
