import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { StrictMode, type ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fetchDaily = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', () => ({ apiFetch: fetchDaily }))
const count = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({ trackFunnelEvent: count }))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))

import DailyTarotLayout from '@/app/tarot/daily/layout'
import DailyCard from '@/components/tarot/table/DailyCard'
import { STREAK_KEY } from '@/lib/tarot/dailyStreak'

const READING = {
  date: '2026-12-23',
  card: { name: 'The Star', nameKo: '별', isReversed: false, image: '/star.webp' },
  hook: 'Rest is part of the work',
  message: 'She pours one jug on the ground.\n\nDo the small, kind thing first.',
}
const answer = (status: number, data: unknown = {}) =>
  new Response(JSON.stringify({ success: status < 400, data }), { status })

/** 요청한 차례대로 답한다. */
function server(...answers: Response[]) {
  fetchDaily.mockReset()
  for (const res of answers) fetchDaily.mockImplementationOnce(async () => res)
}
const asked = () => fetchDaily.mock.calls.map(([path, init]) => `${init.method} ${path}`)
const page = () => document.body.textContent ?? ''
const TURN = 'Turn it for me free'

function show() {
  return render(
    <StrictMode>
      <DailyCard />
    </StrictMode>
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('the free card of the day', () => {
  it('asks the way the old page did, once, and says nothing until the card is turned', async () => {
    server(answer(200, { ready: false }), answer(200, { reading: READING, fresh: true }))
    show()
    const turn = await screen.findByRole('button', { name: TURN })
    expect(asked()).toEqual(['GET /api/tarot/daily', 'POST /api/tarot/daily'])
    const guest = localStorage.getItem('dp_guest')
    expect(guest).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    expect(fetchDaily.mock.calls[1][1].headers['x-dp-guest']).toBe(guest)
    expect(page()).not.toContain(READING.hook)
    expect(page()).not.toMatch(/credit|sign in/i)

    fireEvent.click(turn)
    expect(await screen.findByRole('heading', { name: READING.hook })).toBeTruthy()
    expect(page()).toContain('Do the small, kind thing first.')
    expect(screen.getByRole('link', { name: 'Ask a question' }).getAttribute('href')).toBe('/tarot')
    expect(screen.getByRole('button', { name: 'Share it' })).toBeTruthy()
  })

  it('is lying open when someone comes back to it the same day', async () => {
    localStorage.setItem('tarot:daily-opened', READING.date)
    server(answer(200, { ready: true, reading: READING }))
    show()
    expect(await screen.findByRole('heading', { name: READING.hook })).toBeTruthy()
    expect(asked()).toEqual(['GET /api/tarot/daily'])
    expect(screen.queryByRole('button', { name: TURN })).toBeNull()
  })

  it('counts days in a row', async () => {
    localStorage.setItem('tarot:daily-opened', READING.date)
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-12-22', count: 2 }))
    server(answer(200, { ready: true, reading: READING }))
    show()
    expect(await screen.findByText(/^3 days in a row\./)).toBeTruthy()
  })

  it('looks at the card while it is still being written, then turns it', async () => {
    let finish: (res: Response) => void = () => {}
    server(answer(200, { ready: false }))
    fetchDaily.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
    show()
    fireEvent.click(await screen.findByRole('button', { name: TURN }))
    expect(page()).toContain('Let me look at this one.')
    await act(async () => finish(answer(200, { reading: READING, fresh: true })))
    expect(await screen.findByRole('heading', { name: READING.hook })).toBeTruthy()
  })

  it('waits for another tab that is writing the same card', async () => {
    vi.useFakeTimers()
    server(
      answer(200, { ready: false }),
      answer(429),
      answer(200, { reading: READING, fresh: false })
    )
    show()
    await act(() => vi.advanceTimersByTimeAsync(100))
    fireEvent.click(screen.getByRole('button', { name: TURN }))
    await act(() => vi.advanceTimersByTimeAsync(2600))
    expect(page()).toContain(READING.hook)
  })

  it('can be tried again as often as someone likes', async () => {
    server(answer(200, { ready: false }), answer(503))
    show()
    const again = await screen.findByRole('button', { name: 'Try again' })
    expect(page()).toContain('It’s free, so try again whenever you like.')
    server(answer(200, { ready: true, reading: READING }))
    await act(async () => fireEvent.click(again))
    fireEvent.click(await screen.findByRole('button', { name: TURN }))
    expect(await screen.findByRole('heading', { name: READING.hook })).toBeTruthy()
  })
})

// The step after the card of the day (src/components/site/NextCard.tsx).
describe('the button after the card of the day', () => {
  const turned = async (card: string) => {
    count.mockClear()
    await import('@/lib/sales/cards') // the words come later in the page; here they are ready
    const ask = vi.fn(async () => ({
      ok: true,
      json: async () => ({ data: { cards: { daily: card } } }),
    }))
    vi.stubGlobal('fetch', ask)
    server(answer(200, { ready: true, reading: READING }))
    show()
    const turn = await screen.findByRole('button', { name: TURN })
    // Asked before the card is turned, so nothing changes under the words later.
    await act(async () => void (await new Promise((done) => setTimeout(done, 30))))
    expect(ask).toHaveBeenCalledWith('/api/next-card', {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    fireEvent.click(turn)
    await screen.findByRole('heading', { name: READING.hook })
  }
  const pressed = () => count.mock.calls.filter(([type]) => type === 'next_card_pressed')

  it('is the one it always was unless another card was chosen', async () => {
    await turned('daily_today')
    const link = screen.getByRole('link', { name: 'Ask a question' })
    expect(link.getAttribute('href')).toBe('/tarot')
    expect(document.querySelector('[data-next-card]')).toBeNull()
    fireEvent.click(link)
    expect(pressed()).toEqual([['next_card_pressed', { source: 'daily_today' }]])
  })

  it.each([
    ['daily_three', 'One card is a short answer', 'Ask the cards', '/tarot'],
    ['daily_year', 'That was today. What about your 2027?', 'See your free preview', '/2027'],
  ])('%s puts its words after the card and its way on the button', async (id, title, name, to) => {
    await turned(id)
    expect(screen.getByRole('heading', { name: title })).toBeTruthy()
    expect(page()).toContain('There’s a new one tomorrow.')
    const link = screen.getByRole('link', { name })
    expect(link.getAttribute('href')).toBe(to)
    expect(screen.queryByRole('link', { name: 'Ask a question' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Share it' })).toBeTruthy()
    fireEvent.click(link)
    expect(pressed()).toEqual([['next_card_pressed', { source: id }]])
  })
})

describe('/tarot/daily', () => {
  const shown = () => {
    const today = <p>today’s page</p>
    const result = DailyTarotLayout({ children: today }) as ReactElement
    return result === today ? 'today’s page' : (result.type as { name: string }).name
  }

  it('shows the card of the table, and the page before it once the switch is off', () => {
    vi.stubEnv('TAROT_TABLE', undefined)
    expect(shown()).toBe('DailyCardLoader')
    vi.stubEnv('TAROT_TABLE', 'off')
    expect(shown()).toBe('today’s page')
  })

  it('reaches the ink card only through the lazy loader', () => {
    const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
    const imports = (source: string) =>
      [...source.matchAll(/^import .* from '(.+)'$/gm)].map((m) => m[1])
    expect(imports(read('src/app/tarot/daily/layout.tsx'))).toEqual([
      'react',
      '@/components/tarot/table/DailyCardLoader',
      '@/lib/tarot/table/flag',
    ])
    expect(imports(read('src/components/tarot/table/DailyCardLoader.tsx'))).toEqual([
      'next/dynamic',
    ])
  })
})
