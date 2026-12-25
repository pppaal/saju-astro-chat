/**
 * The draw silences the common signal (it handles a signed-out visitor itself), so it opens the window for too
 * few credits on its own. It hands over the numbers of the answer; without them the window could not say what
 * the spread takes.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { CREDIT_REFUSALS } from '../fixtures/creditRefusals'

const search = new URLSearchParams('question=What%20should%20I%20focus%20on&deck=celestial')
vi.mock('next/navigation', () => ({
  useParams: () => ({ categoryName: 'general', spreadId: 'three-card' }),
  useSearchParams: () => search,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/tarot/general/three-card',
}))
vi.mock('@/lib/tarot/tarot-spreads-data', () => ({
  tarotThemes: [
    {
      id: 'general',
      spreads: [{ id: 'three-card', title: 'Three Card', cardCount: 3, positions: [{}, {}, {}] }],
    },
  ],
}))
vi.mock('@/lib/logger', () => ({
  tarotLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
const showDepleted = vi.fn()
vi.mock('@/contexts/CreditModalContext', () => ({
  useCreditModal: () => ({ showDepleted, showLowCredits: vi.fn(), checkAndShowModal: vi.fn() }),
}))
let draw: () => Response
vi.mock('@/lib/api', () => ({
  apiFetch: vi.fn(async (url: string) => (url === '/api/tarot' ? draw() : new Response('{}'))),
}))

import { useTarotGame } from '@/app/tarot/[categoryName]/[spreadId]/hooks/useTarotGame'

const flush = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

async function pickThreeCards() {
  const { result } = renderHook(() => useTarotGame({ authStatus: 'authenticated' }))
  await flush(900)
  act(() => [4, 17, 31].forEach((seat) => result.current.handleCardClick(seat)))
  await flush(1500)
}

describe('a draw that is refused for too few credits', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    showDepleted.mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens the window with the numbers of the answer', async () => {
    const { body } = CREDIT_REFUSALS.tarotDrawChecked
    draw = () => new Response(JSON.stringify(body), { status: 402 })
    await pickThreeCards()
    expect(showDepleted).toHaveBeenCalledTimes(1)
    expect(showDepleted.mock.calls[0][0]).toMatchObject({ required: 2, remaining: 1 })
  })

  it('opens it all the same when the answer cannot be read', async () => {
    draw = () => new Response('<html>', { status: 402 })
    await pickThreeCards()
    expect(showDepleted).toHaveBeenCalledTimes(1)
  })
})
