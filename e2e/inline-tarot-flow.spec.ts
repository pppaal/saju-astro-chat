import { test, expect } from '@playwright/test'

// The cards inside the counselor: Tools, then "Ask the cards", opens the tarot window
// (src/components/counselor/chat/Composer.tsx, src/components/destiny-map/InlineTarotModal.tsx).
// It shares its server and its card data with the tarot page. A guest gets this far too.
for (const width of [390, 1366]) {
  test(`the tools of the counselor open the cards at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/destiny-counselor', { waitUntil: 'load' })

    // The waiting screen has the same buttons, and none of them can be used yet.
    await expect(page.getByRole('button', { name: 'Menu' })).toBeEnabled({ timeout: 60_000 })
    await page.getByRole('button', { name: 'Tools', exact: true }).click()
    const tools = page.getByRole('dialog', { name: 'Tools' })
    await expect(tools).toBeVisible()
    await tools.getByRole('button', { name: /^Ask the cards/ }).click()

    await expect(tools).toHaveCount(0)
    await expect(page.locator('[aria-labelledby="tarot-modal-title"]')).toBeVisible()
  })
}
