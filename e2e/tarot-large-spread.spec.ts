import { test, expect, type Page } from '@playwright/test'
import { tarotThemes } from '../src/lib/tarot/tarot-spreads-data'

// The two large spreads, five and seven cards, from the card backs to the reading. The server is a
// stand-in; the number of cards comes from the real list of spreads.
const LARGE = ['general-cross', 'celtic-cross']
const THEME = tarotThemes.find((theme) => theme.id === 'general-insight')

function spreadOf(id: string) {
  const spread = THEME?.spreads.find((each) => each.id === id)
  if (!spread) throw new Error(`There is no spread ${id} in tarotThemes`)
  return spread
}

function drawn(cards: number) {
  const side = (n: number, word: string) => ({
    meaning: `${word} meaning ${n}.`,
    meaningKo: `${word} meaning ${n}.`,
    keywords: [`${word}-${n}`],
    keywordsKo: [`${word}-${n}`],
  })
  return Array.from({ length: cards }, (_, i) => ({
    card: {
      id: i,
      name: `Example Card ${i + 1}`,
      nameKo: `예시 카드 ${i + 1}`,
      upright: side(i + 1, 'upright'),
      reversed: side(i + 1, 'reversed'),
    },
    isReversed: i % 2 === 1,
  }))
}

async function standInServer(page: Page, id: string, cards: number) {
  const json = (body: unknown) => ({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })
  const asked: Array<{ cards?: unknown[] }> = []
  await page.route('**/api/auth/session', (route) =>
    route.fulfill(
      json({
        user: { name: 'E2E User', email: 'e2e@example.com' },
        expires: '2099-01-01T00:00:00.000Z',
      })
    )
  )
  await page.route('**/api/tarot/prefetch', (route) => route.fulfill(json({})))
  await page.route('**/api/tarot/save', (route) =>
    route.fulfill(json({ success: true, data: { readingId: 'reading-1' } }))
  )
  await page.route('**/api/tarot', (route) =>
    route.fulfill(
      json({
        category: 'general-insight',
        spread: { ...spreadOf(id), positions: [] },
        drawnCards: drawn(cards),
      })
    )
  )
  await page.route('**/api/tarot/interpret-stream', (route) => {
    asked.push(route.request().postDataJSON() ?? {})
    const reading = {
      overall: `The whole reading of ${id}.`,
      cards: drawn(cards).map(({ card }, i) => ({
        position: `Place ${i + 1}`,
        interpretation: `What card ${i + 1} says to the question.`,
      })),
      advice: [{ title: 'One thing', detail: 'Sleep on it.' }],
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ content: JSON.stringify(reading) })}\n\ndata: [DONE]\n\n`,
    })
  })
  return asked
}

test.describe('Tarot, large spreads', () => {
  for (const id of LARGE) {
    const cards = spreadOf(id).cardCount

    test(`${id}: ${cards} cards from the deck to the reading`, async ({ page }) => {
      const asked = await standInServer(page, id, cards)
      await page.goto(`/tarot/general-insight/${id}?question=e2e-test`, {
        waitUntil: 'domcontentloaded',
      })
      await page.getByTestId('tarot-start-reading').click()

      // From the middle of the row outwards: these lie on the screen of a phone too.
      for (let i = 0; i < cards; i++) {
        await page
          .getByRole('button', { name: `Card ${18 + i}`, exact: true })
          .click({ position: { x: 6, y: 60 } })
      }

      await expect(page.getByText(`The whole reading of ${id}.`)).toBeVisible({ timeout: 15000 })
      await expect(page.getByText(`What card ${cards} says to the question.`)).toBeVisible()
      expect(asked.at(-1)?.cards).toHaveLength(cards)
    })
  }
})
