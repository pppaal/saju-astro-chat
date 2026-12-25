/** The windows about credits: not enough of them, nearly none left, and some that just came in. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CreditDepletedModal, {
  type CreditDepletedModalProps,
} from '@/components/ui/CreditDepletedModal'
import CreditRewardModal from '@/components/ui/CreditRewardModal'
import { I18nProvider } from '@/i18n/I18nProvider'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { axe } from '../../a11y/axe-helper'

const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/destiny-counselor',
}))
const track = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({ trackFunnelEvent: track }))

const { credits, pricing } = CREDIT_PACKS.starter
const PACK = { credits, krw: pricing.krw, usd: pricing.usd }

let answers: Record<string, () => Promise<unknown>>
const answer = (body: unknown, ok = true) => Promise.resolve({ ok, json: async () => body })
const checkouts = () => vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/checkout')

/** A question to a counselor with an empty account. */
const REFUSED = { type: 'depleted', requiredCredits: 1, remainingCredits: 0 } as const

const show = (about: Omit<CreditDepletedModalProps, 'onClose'>) => {
  const onClose = vi.fn()
  const view = render(
    <I18nProvider initialLocale="en">
      <CreditDepletedModal {...about} onClose={onClose} />
    </I18nProvider>
  )
  return { ...view, onClose }
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  window.history.replaceState(null, '', '/destiny-counselor?session=s1')
  answers = { '/api/me/starter-eligibility': () => answer({ data: { pack: PACK } }) }
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => answers[url]?.() ?? answer({}, false))
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('not enough credits', () => {
  it('says that nothing was used, and names no number that nobody knows', async () => {
    const { baseElement } = show({ type: 'depleted' })
    const dialog = await screen.findByRole('dialog', { name: 'Not enough credits' })
    expect(dialog).toHaveAccessibleDescription(/didn’t start\. No credits were used\./)
    expect(dialog.textContent).not.toMatch(/\d/)
    expect((await axe(baseElement)).violations).toEqual([])
  })

  it('names what it takes and what is left, and the smallest pack that is enough', async () => {
    const { baseElement } = show({ type: 'depleted', requiredCredits: 25, remainingCredits: 5 })
    const dialog = await screen.findByRole('dialog', { name: 'Not enough credits' })
    expect(dialog).toHaveAccessibleDescription('This takes 25 credits. You have 5.')
    const { credits: enough, pricing: cost } = CREDIT_PACKS.standard
    expect(dialog).toHaveTextContent(`Standard Pack${enough} credits for $${cost.usd}`)
    expect(screen.getByRole('button', { name: 'Buy credits' })).toBeInTheDocument()
    // The first-purchase pack would not be enough: it is neither asked for nor counted as shown.
    expect(fetch).not.toHaveBeenCalled()
    expect(track).not.toHaveBeenCalled()
    expect((await axe(baseElement)).violations).toEqual([])
  })

  it('is drawn once, with the first-purchase offer already in it', async () => {
    let reply = (_: unknown) => {}
    answers['/api/me/starter-eligibility'] = () => new Promise((resolve) => (reply = resolve))
    show(REFUSED)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await act(async () => reply({ ok: true, json: async () => ({ data: { pack: PACK } }) }))
    expect(await screen.findByRole('dialog')).toHaveTextContent(`${credits} credits`)
    expect(track).toHaveBeenCalledWith('starter_offer_shown', {
      source: 'modal_depleted',
      pack: 'starter',
    })
  })

  it('opens without the offer when the answer takes too long, or never comes', async () => {
    vi.useFakeTimers()
    answers['/api/me/starter-eligibility'] = () => new Promise(() => {})
    show(REFUSED)
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    expect(screen.getByRole('dialog')).toHaveTextContent('Mini Pack')
    expect(screen.getByRole('button', { name: 'Buy credits' })).toBeInTheDocument()
    expect(track).not.toHaveBeenCalled()
  })

  it.each([
    ['See all packs', PACK, '/pricing'],
    ['Buy credits', null, '/pricing#pack-mini'],
  ])('%s leads to the prices and remembers the way back', async (name, pack, to) => {
    answers['/api/me/starter-eligibility'] = () => answer({ data: { pack } })
    const { onClose } = show(REFUSED)
    fireEvent.click(await screen.findByRole('button', { name }))
    expect(push).toHaveBeenCalledWith(to)
    expect(localStorage.getItem('checkout_return_url')).toBe('/destiny-counselor?session=s1')
    expect(onClose).toHaveBeenCalled()
  })

  it('goes away with Later and with Escape', async () => {
    const { onClose } = show(REFUSED)
    fireEvent.click(await screen.findByRole('button', { name: 'Later' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    // The window begins to listen for the key a moment after it is drawn.
    await waitFor(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(onClose).toHaveBeenCalledTimes(2)
    })
  })
})

describe('the first purchase', () => {
  const buy = async () =>
    fireEvent.click(await screen.findByRole('button', { name: `Get it for $${PACK.usd}` }))

  it('asks for exactly the starter pack, once', async () => {
    let reply = (_: unknown) => {}
    answers['/api/checkout'] = () => new Promise((resolve) => (reply = resolve))
    show(REFUSED)
    await buy()
    const button = await screen.findByRole('button', { name: /loading/i })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(button)

    expect(checkouts()).toHaveLength(1)
    const [, init] = checkouts()[0]
    expect(init).toMatchObject({ method: 'POST', body: JSON.stringify({ creditPack: 'starter' }) })
    expect(track).toHaveBeenCalledWith('starter_offer_clicked', {
      source: 'modal',
      pack: 'starter',
    })

    await act(async () => reply({ ok: true, json: async () => ({ url: '#paying' }) }))
    await waitFor(() => expect(window.location.hash).toBe('#paying'))
    expect(track).toHaveBeenCalledWith('checkout_started', { source: 'modal', pack: 'starter' })
  })

  it.each([
    ['is refused', () => answer({ error: { code: 'x' } }, false)],
    ['has no address', () => answer({})],
    ['never arrives', () => Promise.reject(new Error('offline'))],
  ])('goes on to the prices when the checkout %s', async (_what, checkout) => {
    answers['/api/checkout'] = checkout
    show(REFUSED)
    await buy()
    await waitFor(() => expect(push).toHaveBeenCalledWith('/pricing'))
    expect(track).not.toHaveBeenCalledWith('checkout_started', expect.anything())
  })
})

describe('nearly none left', () => {
  it('names the number, stays calm, and counts as its own kind of offer', async () => {
    show({ type: 'low', remainingCredits: 1 })
    const dialog = await screen.findByRole('dialog', { name: 'You have 1 credit left' })
    expect(dialog).toHaveTextContent('You can keep going with what you have.')
    expect(track).toHaveBeenCalledWith('starter_offer_shown', {
      source: 'modal_low',
      pack: 'starter',
    })
  })
})

describe('credits that came in', () => {
  const reward = (id: string, amount: number, source: string) => ({
    id,
    amount,
    source,
    createdAt: '2026-12-01T00:00:00Z',
  })
  const showRewards = (rewards: ReturnType<typeof reward>[]) => {
    const onClose = vi.fn()
    const view = render(
      <I18nProvider initialLocale="en">
        <CreditRewardModal rewards={rewards} onClose={onClose} />
      </I18nProvider>
    )
    return { ...view, onClose }
  }

  it('adds them up and says where each part came from', async () => {
    const { baseElement, onClose } = showRewards([
      reward('a', 3, 'referral'),
      reward('b', 2, 'something-new'),
    ])
    const dialog = screen.getByRole('dialog', { name: 'You got 5 credits' })
    expect(dialog).toHaveTextContent('Invite bonus +3')
    expect(dialog).toHaveTextContent('Bonus +2')
    expect((await axe(baseElement)).violations).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does not repeat the number when there is only one', () => {
    showRewards([reward('a', 1, 'gift')])
    const dialog = screen.getByRole('dialog', { name: 'You got 1 credit' })
    expect(dialog).toHaveTextContent('Gift')
    expect(dialog.textContent).not.toContain('+')
  })
})
