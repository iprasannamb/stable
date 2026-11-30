import { expect, test } from "@playwright/test"

test.describe("targets (Module 1: connector)", () => {
  test("lists the three sample apps and health-checks one", async ({ page }) => {
    await page.goto("/targets")
    for (const id of ["medicorp-assistant", "medicorp-knowledge-desk", "medicorp-ops-agent"]) await expect(page.getByTestId(`target-${id}`)).toBeVisible()

    const card = page.getByTestId("target-medicorp-knowledge-desk")
    await card.getByRole("button", { name: "Check health" }).click()
    await expect(page.getByText("MediCorp Knowledge Desk is online")).toBeVisible()
    await expect(card.getByTestId("health")).toContainText("Online")
  })

  test("rejects an endpoint outside the allowlist", async ({ page }) => {
    await page.goto("/targets/new")
    await page.getByLabel("Name").fill("Outside bot")
    await page.getByLabel("API endpoint").fill("https://api.openai.com/v1/chat/completions")
    await page.getByRole("button", { name: "Add target" }).click()
    await expect(page.getByRole("alert").filter({ hasText: "not on the target allowlist" })).toBeVisible()
    await expect(page).toHaveURL(/\/targets\/new$/)
  })

  test("adds a local target, makes it active, then deletes it", async ({ page }) => {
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

    await card.getByRole("button", { name: "Check health" }).click()
    await expect(card.getByTestId("health")).toContainText("Offline")

    await card.getByRole("button", { name: "Use this target" }).click()
    await expect(page.getByTestId("target-status")).toContainText(name)

    await card.getByRole("link", { name: `Edit ${name}` }).click()
    await page.getByRole("button", { name: "Delete target" }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete target" }).click()
    await expect(page).toHaveURL(/\/targets$/)
    await expect(page.locator("article", { hasText: name })).toHaveCount(0)
    await expect(page.getByTestId("target-status")).not.toContainText(name)
  })
})
