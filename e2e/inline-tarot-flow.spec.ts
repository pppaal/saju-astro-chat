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
    const cards = page.getByRole('dialog', { name: 'What do you want to ask the cards?' })
    await expect(cards).toBeVisible()
    await cards.getByLabel('Your question').fill('Should I take the new job?')
    await cards.getByRole('button', { name: 'Choose how many cards' }).click()
    await expect(page.getByRole('dialog', { name: 'How many cards?' })).toBeVisible()
  })
}
