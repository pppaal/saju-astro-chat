/**
 * The tarot table (TAROT_TABLE, on by default), from the question to the kept page, on a phone.
 *
 *   npm run test:e2e:tarot:table       the new screens
 *   npm run test:e2e:tarot:table:off   the kill switch: the older page
 *
 * Sign-in, the draw, the reading, the reply and the save are answered in this file, so no real
 * reader is called and no credit is used. What is watched closely is money: a request that uses a
 * credit leaves once, and only after a press on a button that shows its cost.
 */
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { tarotTableEnabled } from '../src/lib/tarot/table/flag'
import {
  chunksOf,
  DRAWN,
  QUESTION,
  READING_JSON,
  READING_TEXT,
  SAID,
} from '../tests/fixtures/tarotTable'

const PHONE = { width: 390, height: 844 }
const SMALL_PHONE = { width: 360, height: 640 }
const CRISIS = 'I want to kill myself'
/** An iPhone types the curly apostrophe. */
const TYPED_ON_AN_IPHONE = 'I don’t want to be alive anymore'
const HURT_AT_HOME = 'my husband hits me, should I leave'
const DEAL = '/api/tarot'
const READ = '/api/tarot/interpret-stream'
const REPLY = '/api/tarot/followup'

interface Scene {
  signedIn: boolean
  /** Who is signed in. */
  who: string
  /** hold = the line goes quiet and never answers. */
  read: 'ok' | 'refunded' | 'credits' | 'hold'
  /** The server still has the reading for someone who comes back. */
  kept: boolean
}

interface Asked {
  readonly path: string
  readonly body: Record<string, unknown>
}

const stream = (parts: readonly object[]) =>
  [...parts.map((part) => `data: ${JSON.stringify(part)}`), 'data: [DONE]', ''].join('\n\n')

/** Opens /tarot with everything behind it answered here. `asked` is every tarot request, in order. */
async function open(page: Page, over: Partial<Scene> = {}) {
  const scene: Scene = { signedIn: true, who: 'u1', read: 'ok', kept: true, ...over }
  const asked: Asked[] = []
  await page.addInitScript(() => {
    localStorage.setItem('destinypal-consent', 'denied')
    // The badge of the dev server lies over the buttons at the bottom of a phone.
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style')
      style.textContent = 'nextjs-portal { display: none }'
      document.head.append(style)
    })
  })
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (pathname === '/api/auth/session') {
      const user = { id: scene.who, name: 'Sam', email: 'sam@example.com' }
      return json(scene.signedIn ? { user, expires: '2099-01-01T00:00:00Z' } : null)
    }
    if (pathname === '/api/me/legal-consent') return json({ needsConsent: false })
    if (pathname === '/api/me/profile') return json({ user: { id: scene.who, name: 'Maya' } })
    if (!pathname.startsWith('/api/tarot')) return json({})

    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>
    asked.push({ path: pathname, body })
    if (pathname === DEAL) {
      const drawnCards = Array.from({ length: Number(body.cardCount) }, (_, i) => DRAWN[i % 3])
      return json({ category: {}, spread: {}, drawnCards, drawNonce: 'draw-key' })
    }
    if (pathname === READ) {
      if (scene.read === 'hold') return
      if (scene.read === 'credits') return json({ error: 'insufficient_credits' }, 402)
      const failed = scene.read === 'refunded'
      const parts = failed
        ? [{ content: JSON.stringify({ ...READING_JSON, degraded: true }) }, { refunded: true }]
        : chunksOf(READING_TEXT).map((content) => ({ content }))
      return route.fulfill({ contentType: 'text/event-stream', body: stream(parts) })
    }
    if (pathname === `${READ}/result`) {
      return json(scene.kept ? { ready: true, content: READING_TEXT } : { ready: false })
    }
    if (pathname === REPLY) return json({ answer: 'Then look at The Hermit again. Go slowly.' })
    return json({ success: true, readingId: 'reading-1' })
  })
  await page.goto('/tarot')
  await expect(page.locator('[data-step="ask"]')).toBeVisible()
  const paths = () => asked.map(({ path }) => path)
  return {
    scene,
    asked,
    paths,
    times: (path: string) => paths().filter((asked) => asked === path).length,
  }
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).first()
const press = (page: Page, name: string | RegExp) => button(page, name).click()

/** A tap before the page is alive does nothing, so the first press is repeated until it counts. */
async function ask(page: Page, question = QUESTION) {
  await expect(async () => {
    await page.getByRole('textbox').fill(question)
    await press(page, 'Start my reading')
    await expect(page.locator('[data-step="ask"]')).toHaveCount(0, { timeout: 2000 })
  }).toPass()
}

async function layCards(page: Page, count = 3) {
  await ask(page)
  await press(page, 'I’d go')
  if (count !== 3) {
    await press(page, '3 cards')
    await page
      .getByRole('dialog')
      .getByRole('button', { name: `${count} card` })
      .click()
  }
  await press(page, 'Choose for me')
  await press(page, count === 1 ? /^Keep/ : 'Keep these')
}

async function toFirstCard(page: Page, count = 3) {
  await layCards(page, count)
  await expect(button(page, /Turn it for me/)).toBeVisible()
}

/** Reads every card and stops at the answer. */
async function toAnswer(page: Page) {
  await toFirstCard(page)
  await press(page, /Turn it for me/)
  await press(page, 'And if I look?')
  await press(page, /Turn it for me/)
  await press(page, 'So what tips it?')
  await press(page, /Turn it for me/)
  await press(page, 'So, what do I do now?')
  await expect(page.getByRole('button', { name: 'Keep this page' })).toBeVisible()
}

const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test.describe('the tarot table', () => {
  test.skip(!tarotTableEnabled(), 'needs TAROT_TABLE on or unset')
  // Still pictures, so a slow machine does not decide what is on the screen. Three tests below move.
  test.use({
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    contextOptions: { reducedMotion: 'reduce' },
  })

  test('a visitor lays the cards first and is asked to sign in with nothing sent', async ({
    page,
  }) => {
    const { asked } = await open(page, { signedIn: false })
    await layCards(page)
    await expect(page.getByText('They stay right where you put them.')).toBeVisible()
    await expect(page.getByText('This reading uses 1.')).toBeVisible()
    await expect(page.getByRole('button', { name: /Google/ })).toBeVisible()
    expect(asked).toEqual([])
  })

  test('the whole way: turn, answer, reply, share, keep', async ({ page }) => {
    const { asked, paths, times } = await open(page)
    await toFirstCard(page)
    expect(paths()).toEqual([DEAL])
    await press(page, 'Turn it for me uses 1 credit')

    await expect(page.getByText(SAID[0])).toBeVisible()
    await expect(page.getByText(/Start looking, but keep the job while you do/)).toBeVisible()
    await press(page, 'And if I look?')
    await press(page, 'Turn it for me')
    await press(page, 'So what tips it?')
    await press(page, 'Turn it for me')
    await press(page, 'So, what do I do now?')

    // The answer was said with the first card. This page goes on from there.
    await expect(page.getByText(READING_JSON.overall.split('\n\n')[1])).toBeVisible()
    await expect(page.getByText(/Start looking, but keep the job while you do/)).toHaveCount(0)
    expect(times(READ)).toBe(1)
    const { cards, drawNonce, table } = asked[1].body
    expect(drawNonce).toBe('draw-key')
    expect(cards).toHaveLength(3)
    expect(table).toBeTruthy()

    // Writing costs nothing. The credit is used by the button that says so.
    await page.getByLabel('Your answer').fill('The people')
    expect(times(REPLY)).toBe(0)
    await press(page, 'Send 1 credit')
    await expect(page.getByText('Then look at The Hermit again. Go slowly.')).toBeVisible()
    expect(times(REPLY)).toBe(1)

    await press(page, 'Make a picture to share')
    await expect(page.getByRole('switch', { name: 'Show my question' })).not.toBeChecked()
    const picture = page.waitForEvent('download')
    await press(page, 'Save picture')
    expect((await picture).suggestedFilename()).toMatch(/\.png$/)
    await page.keyboard.press('Escape')

    await press(page, 'Keep this page')
    await press(page, 'Stamp it and keep it')
    const file = page.waitForEvent('download')
    await press(page, /^Put .* in my calendar$/)
    const day = await readFile(await (await file).path(), 'utf8')
    expect(day).toContain('BEGIN:VEVENT')
    expect(day).not.toContain('job')
    expect([times(DEAL), times(READ), times(REPLY)]).toEqual([1, 1, 1])
  })

  test('a failed reading says the credit is back, and only a press tries again', async ({
    page,
  }) => {
    const { scene, times } = await open(page, { read: 'refunded' })
    await toFirstCard(page)
    await press(page, /Turn it for me/)
    await expect(page.getByText(/Your credit is back already/)).toBeVisible()
    await page.waitForTimeout(1500)
    expect(times(READ)).toBe(1)
    scene.read = 'ok'
    await press(page, 'Try again (uses 1 credit)')
    await expect(page.getByText(SAID[0])).toBeVisible()
    expect(times(READ)).toBe(2)
    expect(times(DEAL)).toBe(1)
  })

  test('out of credits: nothing was used, and the way back is kept', async ({ page }) => {
    await open(page, { read: 'credits' })
    await toFirstCard(page)
    await press(page, /Turn it for me/)
    await expect(page.getByText('You’re out of credits.')).toBeVisible()
    await expect(page.getByText(/is back/)).toHaveCount(0)
    await press(page, 'Get credits')
    await expect(page.getByRole('dialog')).toContainText('This takes 1 credit.')
  })

  test('a reload in the middle picks the paid reading up without paying again', async ({
    page,
  }) => {
    const { scene, times } = await open(page, { read: 'hold' })
    await toFirstCard(page)
    await press(page, /Turn it for me/)
    await expect.poll(() => times(READ)).toBe(1)
    await page.reload()
    await expect(page.getByText(SAID[0])).toBeVisible()
    expect(times(READ)).toBe(1)
    expect(scene.read).toBe('hold')
  })

  test('someone else who signs in on the same tab gets an empty table and pays for nothing', async ({
    page,
  }) => {
    const { scene, asked, times } = await open(page)
    await toFirstCard(page)
    await press(page, /Turn it for me/)
    await expect(page.getByText(SAID[0])).toBeVisible()
    // The first person's own reading is saved once it is whole. After that, nothing more may be sent.
    await expect.poll(() => times('/api/tarot/save')).toBe(1)
    asked.length = 0
    scene.who = 'u2'
    await page.reload()
    await expect(page.locator('[data-step="ask"]')).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveValue('')
    await expect(page.getByRole('textbox')).toBeVisible()
    await page.waitForTimeout(1500)
    expect(asked).toEqual([])
    expect(await page.evaluate(() => sessionStorage.getItem('tarot:table'))).toBeNull()
  })

  test('a reading that cannot be found again waits for a press on the cost', async ({ page }) => {
    const { scene, asked, times } = await open(page, { read: 'hold', kept: false })
    await toFirstCard(page)
    await press(page, /Turn it for me/)
    await expect.poll(() => times(READ)).toBe(1)
    // The card was turned longer ago than the server ever writes, so nothing can still be on its way.
    await page.evaluate(() => {
      const left = JSON.parse(sessionStorage.getItem('tarot:table') ?? '{}')
      const earlier = { ...left, askedAt: left.askedAt - 200_000, dealtAt: left.dealtAt - 200_000 }
      addEventListener('pagehide', () =>
        sessionStorage.setItem('tarot:table', JSON.stringify(earlier))
      )
    })
    await page.reload()
    await expect(page.getByText(/your cards are face down again/)).toBeVisible()
    expect(times(READ)).toBe(1)
    scene.read = 'ok'
    await press(page, 'Turn it for me uses 1 credit')
    await expect(page.getByText(SAID[0])).toBeVisible()
    const [first, second] = asked.filter(({ path }) => path === READ)
    expect(second.body.turnId).not.toBe(first.body.turnId)
    expect(second.body.drawNonce).toBe(first.body.drawNonce)
  })

  test('the phone’s Back button goes back one step and keeps the question', async ({ page }) => {
    await page.goto('/about')
    const { asked } = await open(page, { signedIn: false })
    await layCards(page)
    const step = (name: string) => expect(page.locator(`[data-step="${name}"]`)).toBeVisible()
    await step('signIn')
    for (const name of ['choose', 'mix', 'askBack', 'ask']) {
      await page.goBack()
      await step(name)
    }
    await expect(page.getByRole('textbox')).toHaveValue(QUESTION)
    await page.goBack()
    await expect(page).toHaveURL(/\/about$/)
    await page.goForward()
    await step('ask')
    await expect(page.getByRole('textbox')).toHaveValue(QUESTION)
    expect(asked).toEqual([])
  })

  test('coming back from sign-in never shows an empty question box, however slow the page is', async ({
    page,
  }) => {
    const { scene, times } = await open(page, { signedIn: false })
    await layCards(page)
    await expect(page.getByRole('button', { name: /Google/ })).toBeVisible()
    scene.signedIn = true
    // The scripts are held back, as on a slow phone. Only the page from the server is there.
    let wake = () => {}
    const asleep = new Promise<void>((resolve) => (wake = resolve))
    await page.route('**/_next/static/**/*.js*', async (route) => {
      await asleep
      await route.continue()
    })
    const line = page.getByText('Picking up where you left off.')
    // Every frame after the return is written down: neither the empty box nor the sign-in may flicker.
    await page.addInitScript(() => {
      const frames: string[] = []
      Object.assign(window, { frames })
      const look = () => {
        frames.push(document.querySelector<HTMLElement>('[data-step]')?.innerText ?? '')
        requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    })
    await page.reload({ waitUntil: 'commit' })
    await expect(line).toBeVisible()
    await expect(page.getByRole('textbox')).toBeHidden()
    wake()
    await expect(button(page, /Turn it for me/)).toBeVisible()
    await expect(line).toHaveCount(0)
    const seen = await page.evaluate(() => (window as unknown as { frames: string[] }).frames)
    expect(seen.join('\n')).toContain('Picking up where you left off.')
    expect(seen.join('\n')).not.toMatch(/What’s on your mind|Continue with Google/)
    expect(times(DEAL)).toBe(1)
  })

  for (const { sentence, call } of [
    { sentence: TYPED_ON_AN_IPHONE, call: /988/ },
    { sentence: HURT_AT_HOME, call: /1-800-799-7233/ },
  ]) {
    test(`a visitor who writes "${sentence}" sees who to call, not a card`, async ({ page }) => {
      const { asked } = await open(page, { signedIn: false })
      await ask(page, sentence)
      await expect(page.getByText('Let’s leave the cards for now.')).toBeVisible()
      await expect(page.getByRole('link', { name: call }).first()).toBeInViewport()
      await expect(page.getByRole('button', { name: /Google/ })).toHaveCount(0)
      await press(page, 'That isn’t what I meant, go back')
      await ask(page)
      await page.getByRole('textbox').fill(sentence)
      await press(page, 'That’s it')
      await expect(page.getByRole('link', { name: call }).first()).toBeInViewport()
      expect(asked).toEqual([])
    })
  }

  test('a crisis in any box puts the cards down before anything is sent', async ({ page }) => {
    const { asked, times } = await open(page)
    const care = page.getByText('Let’s leave the cards for now.')
    await ask(page, CRISIS)
    await expect(care).toBeVisible()
    await expect(page.getByRole('link', { name: /988/ }).first()).toBeVisible()
    await press(page, 'That isn’t what I meant, go back')

    await ask(page)
    await page.getByRole('textbox').fill(CRISIS)
    await press(page, 'That’s it')
    await expect(care).toBeVisible()
    expect(asked).toEqual([])

    await page.goto('/tarot')
    await toAnswer(page)
    await page.getByRole('textbox').fill(CRISIS)
    await press(page, 'Send 1 credit')
    await expect(care).toBeVisible()
    expect(times(REPLY)).toBe(0)
  })

  test('the first screen fits a small phone', async ({ page }) => {
    await page.setViewportSize(SMALL_PHONE)
    await open(page)
    await expect(page.getByText('Today’s card is free')).toBeInViewport()
    await page.getByRole('textbox').fill(QUESTION)
    await expect(button(page, 'Start my reading')).toBeInViewport({ ratio: 1 })
    expect(await noSidewaysScroll(page)).toBe(true)
  })
})

test.describe('the tarot table, moving', () => {
  test.skip(!tarotTableEnabled(), 'needs TAROT_TABLE on or unset')
  test.use({ viewport: PHONE, isMobile: true, hasTouch: true })

  test('seven cards find their places one by one, and say 2 credits before anything is used', async ({
    page,
  }) => {
    const { asked, times } = await open(page)
    await toFirstCard(page, 7)
    await expect(button(page, 'Turn it for me uses 2 credits')).toBeVisible()
    expect(asked[0].body.cardCount).toBe(7)
    expect(times(READ)).toBe(0)
  })

  test('the card turns over, the words arrive, and hurrying is one press', async ({ page }) => {
    const { times } = await open(page)
    await toFirstCard(page)
    await press(page, /Turn it for me/)
    await press(page, 'Show it all')
    await expect(page.getByText('He just won’t see much on the way.')).toBeVisible()
    expect(await noSidewaysScroll(page)).toBe(true)
    expect(times(READ)).toBe(1)
  })

  test('the menu: silent until asked, less motion, and straight to the answer once it is paid for', async ({
    page,
  }) => {
    const { times } = await open(page)
    await toFirstCard(page)
    const menu = page.getByRole('dialog', { name: 'Menu' })
    const toTheAnswer = menu.getByRole('button', { name: 'Go straight to the answer' })
    await press(page, 'Menu')
    await expect(menu.getByRole('switch', { name: 'Sound' })).not.toBeChecked()
    await menu.getByRole('switch', { name: 'Less motion' }).check()
    await expect(page.locator('[data-step][data-calm]')).toBeVisible()
    await expect(toTheAnswer).toHaveCount(0)
    await menu.getByRole('button', { name: 'Close' }).click()
    await press(page, /Turn it for me/)
    await press(page, 'Menu')
    await toTheAnswer.click()
    await expect(page.getByRole('button', { name: 'Keep this page' })).toBeVisible()
    expect(times(READ)).toBe(1)
  })
})

test.describe('the switch is off', () => {
  test.skip(tarotTableEnabled(), 'needs TAROT_TABLE=off')

  test('the older tarot page is served and nothing of the table is loaded', async ({ page }) => {
    const files: string[] = []
    page.on('response', async (res) => {
      if (/\.(css|js)(\?|$)/.test(res.url())) files.push(await res.text().catch(() => ''))
    })
    await page.goto('/tarot')
    await expect(page.locator('textarea').first()).toBeVisible()
    await expect(page.locator('[data-step]')).toHaveCount(0)
    expect(files.some((text) => text.includes('Lift a corner with your finger'))).toBe(false)
  })
})
