/** What the profile asks before it deletes or refunds something, and what it says afterwards. */
import { readFileSync } from 'fs'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { signOut } from 'next-auth/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountSection } from '@/app/profile/components/AccountSection'
import { PeopleSection } from '@/app/profile/components/PeopleSection'
import { PurchasesSection } from '@/app/profile/components/PurchasesSection'
import type { PurchaseRow, SavedPerson } from '@/app/profile/components/profileShared'
import { REFUND_WORDS, refundProblem } from '@/app/profile/refundWords'
import { ToastProvider } from '@/components/ui/Toast'
import { axe } from '../../a11y/axe-helper'

const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const answer = (status: number, body: unknown) => ({
  ok: status < 400,
  status,
  json: async () => body,
})
const calls = () => vi.mocked(fetch).mock.calls
const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

// The windows' code comes when they open. On a busy machine that takes longer than findBy waits.
beforeAll(async () => {
  await import('@/components/site/QuestionWindow')
  await import('@/app/profile/components/DeleteAccountWindow')
})
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('removing somebody', () => {
  const mina: SavedPerson = { id: 'p1', name: 'Mina', relation: 'friend' }
  const onRemoved = vi.fn()
  const show = (people: SavedPerson[] | null) =>
    render(
      <PeopleSection
        people={people}
        locale="en"
        onAdded={vi.fn()}
        onRemoved={onRemoved}
        onTryAgain={vi.fn()}
      />,
      { wrapper: ToastProvider }
    )

  it('asks first, and says what is lost and what is not', async () => {
    const { baseElement } = show([mina])
    tap('Remove Mina')
    const dialog = await screen.findByRole('dialog', { name: 'Remove Mina?' })
    expect(dialog).toHaveAccessibleDescription(/birth details are deleted.*Past readings stay/)
    expect((await axe(baseElement)).violations).toEqual([])
    tap('Cancel')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fetch).not.toHaveBeenCalled()
  })

  it('removes after a yes', async () => {
    vi.mocked(fetch).mockResolvedValue(answer(200, {}) as Response)
    show([mina])
    tap('Remove Mina')
    await screen.findByRole('dialog')
    tap('Remove')
    await waitFor(() => expect(onRemoved).toHaveBeenCalledWith('p1'))
    expect(calls()).toEqual([['/api/me/circle?id=p1', { method: 'DELETE' }]])
  })

  it('says so when it did not work', async () => {
    vi.mocked(fetch).mockResolvedValue(answer(500, {}) as Response)
    show([mina])
    tap('Remove Mina')
    await screen.findByRole('dialog')
    tap('Remove')
    expect(await screen.findByRole('dialog', { name: 'We couldn’t remove Mina' })).toBeVisible()
    expect(onRemoved).not.toHaveBeenCalled()
  })

  it('does not call a list empty that could not be loaded', () => {
    const { unmount } = show(null)
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t load the people you saved/)
    expect(screen.queryByText('Nobody yet.')).not.toBeInTheDocument()
    unmount()
    show([])
    expect(screen.getByText('Nobody yet.')).toBeVisible()
  })
})

describe('refunding a pack', () => {
  const pack = (): PurchaseRow => ({
    id: 'buy1',
    createdAt: new Date().toISOString(),
    amount: 30,
    remaining: 30,
    expiresAt: new Date(Date.now() + 80 * 86_400_000).toISOString(),
    expired: false,
    source: 'purchase',
  })
  const onRefunded = vi.fn(async () => undefined)
  const show = (purchases: PurchaseRow[] | null = [pack()]) =>
    render(
      <PurchasesSection
        purchases={purchases}
        locale="en"
        onRefunded={onRefunded}
        onTryAgain={vi.fn()}
      />
    )
  const askForIt = async () => {
    show()
    tap('Refund')
    await screen.findByRole('dialog', { name: 'Refund this pack of 30 credits?' })
    tap('Refund it')
  }

  it('says before anything happens that the credits go, and that a fee stays behind', async () => {
    const { baseElement } = show()
    tap('Refund')
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveAccessibleDescription(/30 credits come off.*fee: about 3\.5% plus 300/)
    expect((await axe(baseElement)).violations).toEqual([])
    tap('Keep the credits')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(fetch).not.toHaveBeenCalled()
  })

  it('says how much goes back, how much stays, and when it arrives', async () => {
    vi.mocked(fetch).mockResolvedValue(
      answer(200, { success: true, data: { refundedKrw: 9000, feeWithheld: 900 } }) as Response
    )
    await askForIt()
    const dialog = await screen.findByRole('dialog', { name: 'Your refund is on its way' })
    expect(dialog).toHaveAccessibleDescription(/₩9,000 goes back.*5 to 10 business days.*₩900/)
    expect(JSON.parse(calls()[0][1]?.body as string)).toEqual({ purchaseId: 'buy1' })
    expect(onRefunded).toHaveBeenCalled()
  })

  it('never says how it went when the connection broke', async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'))
    await askForIt()
    const dialog = await screen.findByRole('dialog', { name: 'We lost the connection' })
    expect(dialog).toHaveAccessibleDescription(/can’t tell whether the refund went through/)
    expect(onRefunded).toHaveBeenCalled()
  })

  it('leads to the contact page when it is ours to fix', async () => {
    vi.mocked(fetch).mockResolvedValue(
      answer(500, {
        error: { code: 'INTERNAL_ERROR', message: 'stripe_refund_failed' },
      }) as Response
    )
    await askForIt()
    await screen.findByRole('dialog', { name: 'The refund didn’t go through' })
    tap('Write to us')
    await waitFor(() => expect(push).toHaveBeenCalledWith('/contact'))
  })

  it('turns every code of the refund route into sentences', () => {
    const route = readFileSync('src/app/api/me/refund-credit-pack/route.ts', 'utf8')
    const codes = [...route.matchAll(/apiError\(\s*ErrorCodes\.\w+,\s*['`]([a-z_]+)/g)]
      .map(([, code]) => code)
      .filter((code) => code !== 'unauthorized')
    expect(codes.length).toBeGreaterThan(10)
    for (const locale of ['en', 'ko'] as const) {
      const words = REFUND_WORDS[locale]
      for (const code of codes) {
        const { title, text } = refundProblem(words, 400, code)
        expect(`${title} ${text}`).not.toMatch(/_|undefined/)
      }
      expect(refundProblem(words, 400, 'partially_used (used=3/12)')).toBe(words.used)
      expect(refundProblem(words, 400, 'refund_window_expired')).toBe(words.tooLate)
      expect(refundProblem(words, 400, 'already_refunded_or_expired')).toBe(words.alreadyDone)
      expect(refundProblem(words, 429, undefined)).toBe(words.tooOften)
      expect(refundProblem(words, 500, 'stripe_refund_failed')).toBe(words.failed)
    }
  })

  it('does not say that nothing was bought when the list could not be loaded', () => {
    const { unmount } = show(null)
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t load your purchases/)
    expect(screen.queryByText('No purchases yet.')).not.toBeInTheDocument()
    unmount()
    show([])
    expect(screen.getByText('No purchases yet.')).toBeVisible()
  })
})

describe('deleting the account', () => {
  const open = async (email: string | null = 'Ann@Example.com') => {
    const view = render(<AccountSection locale="en" email={email} credits={27} />)
    tap('Delete account')
    const dialog = await screen.findByRole('dialog', { name: 'Delete your account?' })
    return { ...view, dialog, field: within(dialog).getByRole('textbox') }
  }
  const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })

  it('says what is lost and what is kept, and waits for the e-mail address', async () => {
    const { baseElement, dialog, field } = await open()
    expect(dialog).toHaveAccessibleDescription(
      /deleted for good.*Payment records are kept for 5 years.*Links you’ve shared.*90 days.*You still have 27 credits\.$/
    )
    expect(field).toHaveAccessibleName('To confirm, type Ann@Example.com')
    expect((await axe(baseElement)).violations).toEqual([])
    const yes = screen.getByRole('button', { name: 'Delete forever' })
    expect(yes).toBeDisabled()
    type(field, 'someone@example.com')
    expect(yes).toBeDisabled()
    fireEvent.submit(field)
    type(field, ' ann@example.com ')
    expect(yes).toBeEnabled()
    tap('Keep my account')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('deletes, then signs out', async () => {
    vi.mocked(fetch).mockResolvedValue(answer(200, { data: { deleted: true } }) as Response)
    vi.mocked(signOut).mockResolvedValue(undefined as never)
    const { field } = await open(null)
    type(field, 'DELETE')
    tap('Delete forever')
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' }))
    expect(calls()[0][0]).toBe('/api/me/account')
    expect(calls()[0][1]).toMatchObject({ method: 'DELETE', body: '{"confirm":"DELETE"}' })
  })

  it.each([
    [answer(400, { error: { code: 'VALIDATION_ERROR' } }), /doesn’t match/],
    [answer(500, {}), /wasn’t deleted/],
    // Not from our server: it says nothing about the account.
    [answer(404, {}), /wasn’t deleted/],
    [new TypeError('Failed to fetch'), /can’t tell whether your account was deleted/],
  ])('stays open and says why when it did not work (%#)', async (result, sentence) => {
    if (result instanceof Error) vi.mocked(fetch).mockRejectedValue(result)
    else vi.mocked(fetch).mockResolvedValue(result as Response)
    const { field } = await open(null)
    type(field, 'delete')
    tap('Delete forever')
    expect(await screen.findByRole('alert')).toHaveTextContent(sentence)
    expect(signOut).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeVisible()
  })

  it('signs out on the next try when only the answer of the first one was lost', async () => {
    vi.mocked(fetch)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(answer(404, { error: { code: 'NOT_FOUND' } }) as Response)
    vi.mocked(signOut).mockResolvedValue(undefined as never)
    const { field } = await open(null)
    type(field, 'DELETE')
    tap('Delete forever')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Try again.*signed out/)
    tap('Delete forever')
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' }))
  })

  it('cannot be closed while it is deleting', async () => {
    vi.mocked(fetch).mockReturnValue(new Promise(() => {}))
    const { field } = await open(null)
    type(field, 'DELETE')
    tap('Delete forever')
    const waiting = await screen.findByRole('button', { name: 'Deleting…' })
    fireEvent.click(waiting)
    expect(fetch).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.getByRole('dialog')).toBeVisible()
  })
})
