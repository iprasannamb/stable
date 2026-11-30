import { expect, test } from "@playwright/test"

test.describe("app shell", () => {
  test("renders navigation, header and target status without console errors", async ({ page }) => {
    const errors: string[] = []
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
    page.on("pageerror", (e) => errors.push(e.message))

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/")
    const nav = page.getByRole("navigation", { name: "Main" })
    await expect(nav.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page")
    await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible()
    await expect(page.getByTestId("target-status")).toContainText("MediCorp HelpBot")

    await nav.getByRole("link", { name: "Findings" }).click()
    await expect(page).toHaveURL(/\/findings$/)
    await expect(page.getByRole("heading", { level: 1, name: "Findings" })).toBeVisible()
    expect(errors).toEqual([])
  })

  test("theme toggle switches theme and persists across reloads", async ({ page }) => {
    await page.goto("/")
    const html = page.locator("html")
    await expect(html).toHaveClass(/\bdark\b/)

    await page.getByTestId("theme-toggle").click()
    await expect(html).not.toHaveClass(/\bdark\b/)

    await page.reload()
    await expect(html).not.toHaveClass(/\bdark\b/)

    await page.getByTestId("theme-toggle").click()
    await page.reload()
    await expect(html).toHaveClass(/\bdark\b/)
  })

  test("sidebar collapse persists across reloads", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/")
    await page.getByTestId("sidebar-toggle").click()
    await expect(page.locator("html")).toHaveAttribute("data-sidebar", "collapsed")
    await page.reload()
    await expect(page.locator("html")).toHaveAttribute("data-sidebar", "collapsed")
  })

  test("mobile drawer opens, navigates and closes", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto("/")
    await expect(page.getByTestId("sidebar-toggle")).toBeHidden()

    await page.getByRole("button", { name: "Open navigation" }).click()
    const drawer = page.getByRole("dialog")
    await expect(drawer).toBeVisible()
    await drawer.getByRole("link", { name: "Reports" }).click()

    await expect(page).toHaveURL(/\/reports$/)
    await expect(drawer).toBeHidden()
    await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible()
  })
})
