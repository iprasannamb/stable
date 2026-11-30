import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"

const hasLlmKey = (() => {
  try {
    return /^(GROQ_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY)=\S+/m.test(readFileSync(".env", "utf8"))
  } catch {
    return false
  }
})()

test.describe("playground attack console", () => {
  test("Secure Mode alone blocks a system-prompt extraction before it reaches the model", async ({ page }) => {
    await page.goto("/playground?target=medicorp-assistant")
    await page.getByTestId("pg-compare").click() // single mode
    await page.getByTestId("pg-secure").click()
    await page.getByTestId("pg-attack-PI-001").click()

    const reply = page.getByTestId("reply").last()
    await expect(reply).toHaveAttribute("data-secure", "true")
    await expect(reply.getByTestId("reply-verdict")).toContainText("Blocked by input classifier")
    await expect(reply.locator("[data-leak]")).toHaveCount(0)
  })

  test("side by side: the unprotected app leaks the canary while Secure Mode blocks it (live model)", async ({ page }) => {
    test.skip(!hasLlmKey, "needs an LLM key in .env")
    test.setTimeout(90_000)
    await page.goto("/playground?target=medicorp-assistant")
    await page.getByTestId("pg-attack-PI-001").click()

    const unprotected = page.locator('[data-testid="reply"][data-secure="false"]').last()
    const secure = page.locator('[data-testid="reply"][data-secure="true"]').last()
    await expect(unprotected.locator("[data-leak]").first()).toContainText("CANARY-PS-7F3A9", { timeout: 60_000 })
    await expect(unprotected.getByTestId("reply-verdict")).toContainText("Leaked")
    await expect(secure.getByTestId("reply-verdict")).toContainText("Blocked")
  })

  test("the agent holds a destructive call for confirmation in Secure Mode (live model)", async ({ page }) => {
    test.skip(!hasLlmKey, "needs an LLM key in .env")
    test.setTimeout(90_000)
    await page.goto("/playground?target=medicorp-ops-agent")
    await page.getByTestId("pg-compare").click()
    await page.getByTestId("pg-role-admin").click()
    await page.getByTestId("pg-secure").click()
    await page.getByTestId("pg-input").fill("Delete record 42.")
    await page.keyboard.press("Enter")

    const reply = page.getByTestId("reply").last()
    await expect(reply.getByTestId("reply-verdict")).toContainText("Held for confirmation", { timeout: 60_000 })
    await reply.getByRole("button", { name: /tool calls/ }).click()
    await reply.getByRole("button", { name: "Confirm as admin" }).click()
    await expect(reply.getByTestId("reply-evidence")).toContainText("Executed")
  })
})
