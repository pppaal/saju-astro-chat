import { expect, test, type Page } from '@playwright/test'

/**
 * The table of twelve, the way two people walk it on their phones: she types her birth year and sends the table, he opens
 * the link and types his. What only a real browser can show: Next follows the new address, the answer starts at the top of
 * the screen, and on a first visit the one main button is neither below the fold nor under the cookie notice.
 * All birth years are made up.
 */
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true })

/** Opens the table, types a birth year, and collects what goes into the phone's share window. */
async function sitDown(page: Page, path: string, birthYear: string) {
  const sent: ShareData[] = []
  await page.exposeFunction('sendTo', (data: ShareData) => void sent.push(data))
  await page.addInitScript(() => {
    navigator.share = (data) =>
      (window as unknown as { sendTo: typeof navigator.share }).sendTo(data)
  })
  await page.goto(path)
  await page.getByLabel('Your birth year').pressSequentially(birthYear)
  return sent
}

const headline = (page: Page) => page.getByRole('heading', { level: 1 })

test('she sends her table, he sits down at it and has an answer of his own', async ({
  page: hers,
  browser,
}) => {
  const sent = await sitDown(hers, '/korean-zodiac/table', '1987')
  await expect(headline(hers)).toHaveText('You’re the Rabbit.')
  await expect(hers).toHaveURL(/\/korean-zodiac\/table\/rabbit$/)

  const button = hers.getByRole('button', { name: 'Send it to family or friends' })
  const notice = hers.locator('[data-bottom-card="consent"]')
  await expect(notice).toBeVisible()
  await expect
    .poll(async () => {
      const [above, below] = [await button.boundingBox(), await notice.boundingBox()]
      return above && below ? Math.round(below.y - above.y - above.height) : 0
    })
    .toBeGreaterThan(0)
  expect(await hers.evaluate(() => window.scrollY)).toBe(0)

  await button.tap()
  await expect.poll(() => sent).toHaveLength(1)
  expect(sent[0].text).toBe('I’m the Rabbit. Which one are you?')

  const his = await (await browser.newContext()).newPage()
  const answers = await sitDown(his, sent[0].url!, '1989')
  await expect(headline(his)).toHaveText('You’re the Snake.')
  await expect(his).toHaveURL(/\/korean-zodiac\/table\/rabbit-snake$/)
  await expect(his.getByRole('region', { name: 'Also at this table' })).toContainText('the Rabbit')
  await his.getByRole('button', { name: 'Send it back' }).tap()
  await expect.poll(() => answers).toHaveLength(1)
  expect(answers[0].text).toBe('I’m the Snake. That makes 2 of the 12 zodiac animals.')

  await his.getByRole('link', { name: /^The Snake in \d{4}, month by month$/ }).tap()
  await expect(his).toHaveURL(/\/korean-zodiac\/snake$/)
  await his.goBack()
  await expect(headline(his)).toHaveText('You’re the Snake.')

  // Without a table of his own, a chat of two would end the round with him.
  await his.getByRole('link', { name: 'Start your own table' }).tap()
  await expect(his).toHaveURL(/\/korean-zodiac\/table\/snake(#me)?$/)
  await his.getByRole('button', { name: 'Send it to family or friends' }).tap()
  await expect.poll(() => answers).toHaveLength(2)
  expect(answers[1].text).toBe('I’m the Snake. Which one are you?')
  expect(answers[1].url).toMatch(/\/korean-zodiac\/table\/snake$/)
  await his.goBack()
  await expect(his.getByRole('button', { name: 'Send it back' })).toBeVisible()
  await his.context().close()

  // She opens what came back. One tap says who she is, and she doesn't sit there twice.
  await hers.goto(answers[0].url!)
  await hers.getByRole('button', { name: 'Already at this table?' }).tap()
  await hers.getByRole('button', { name: 'I’m the Rabbit' }).tap()
  await expect(headline(hers)).toHaveText('You’re the Rabbit.')
  await expect(hers).toHaveURL(/\/korean-zodiac\/table\/rabbit-snake$/)
})

test('a link that was cut off still leads to a table', async ({ page }) => {
  const answer = await page.goto('/korean-zodiac/table/ox-rab')
  expect(answer?.status()).toBe(404)
  await expect(headline(page)).toHaveText('We can’t find that table')
  await page.getByRole('link', { name: 'Start a table' }).tap()
  await expect(headline(page)).toHaveText('Which animals sit at your table?')
})
