/**
 * 프로필의 팩 환불 — 낸 돈을 전부 돌려준다고 말하고, Stripe 가 말한 금액과 통화를 보여 주고,
 * 오류는 코드가 아니라 쉬운 말로 말한다(EN·KO).
 */
import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PurchasesSection } from '@/app/profile/components/PurchasesSection'
import { REFUND_WORDS, refundProblem } from '@/app/profile/refundWords'

vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const FEE = /fee|3\.5|₩300|수수료|차감/i
const day = 86_400_000

const pack = {
  id: 'pack-1',
  createdAt: new Date(Date.now() - day).toISOString(),
  amount: 30,
  remaining: 30,
  expiresAt: new Date(Date.now() + 300 * day).toISOString(),
  expired: false,
  source: 'purchase',
}

const onRefunded = vi.fn(async () => {})
const mockFetch = global.fetch as ReturnType<typeof vi.fn>
const answer = (status: number, body: unknown) =>
  mockFetch.mockResolvedValueOnce({ ok: status < 400, status, json: async () => body })
const refuse = (status: number, message: string) => answer(status, { error: { message } })

function show(locale: 'en' | 'ko' = 'en', p: typeof pack & { refund?: string } = pack) {
  return render(
    <PurchasesSection
      purchases={{ purchases: [p] } as never}
      loading={false}
      locale={locale}
      onRefunded={onRefunded}
    />
  )
}
const press = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  mockFetch.mockReset()
  onRefunded.mockClear()
  window.confirm = vi.fn(() => true)
  window.alert = vi.fn()
})

describe('환불 창', () => {
  it.each(['en', 'ko'] as const)(
    '%s: 낸 돈을 전부 돌려준다고 묻는다 — 수수료 얘기는 없다',
    (locale) => {
      vi.mocked(window.confirm).mockReturnValue(false)
      show(locale)
      press(/Refund|환불/)
      const text = vi.mocked(window.confirm).mock.calls[0][0] as string
      expect(text).toMatch(locale === 'ko' ? /낸 돈을 전부/ : /everything you paid/)
      expect(text).not.toMatch(FEE)
      expect(mockFetch).not.toHaveBeenCalled()
    }
  )

  it.each([
    ['en', 999, 'usd', '$9.99'],
    ['en', 1200, 'jpy', '¥1,200'],
    ['ko', 5900, 'krw', '₩5,900'],
  ] as const)('%s: %i %s 는 %s 로 보인다', async (locale, refundAmount, currency, shown) => {
    answer(200, { data: { refundAmount, currency } })
    show(locale)
    press(/Refund|환불/)
    await waitFor(() => expect(window.alert).toHaveBeenCalled())
    const text = vi.mocked(window.alert).mock.calls[0][0] as string
    expect(text).toContain(shown)
    expect(text).not.toMatch(FEE)
    expect(onRefunded).toHaveBeenCalledTimes(1)
  })

  /** 크레딧은 거뒀고 돈이 나갔는지는 모르는 팩 — 서버가 목록에 적어 준다. */
  const held = { ...pack, remaining: 0, expired: true, refund: 'open' }

  it.each(['en', 'ko'] as const)(
    '%s: 확인되지 않은 환불은 새로 연 화면에서도 상태와 문장과 버튼이 있다',
    async (locale) => {
      const words = REFUND_WORDS[locale]
      show(locale, held)
      expect(screen.getByRole('status')).toHaveTextContent(words.unconfirmed.text)
      expect(
        screen.getByText(locale === 'ko' ? /· 환불 확인 중/ : /· checking your refund/)
      ).toBeVisible()
      expect(screen.queryByText(/expired|만료됨/)).toBeNull()

      // 이미 거둔 환불이다 — 다시 묻지 않는다.
      answer(200, { data: { refundAmount: 999, currency: 'usd' } })
      press(locale === 'ko' ? /다시 확인/ : /Check again/)
      await waitFor(() => expect(window.alert).toHaveBeenCalled())
      expect(window.confirm).not.toHaveBeenCalled()
      expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({ purchaseId: 'pack-1' })
    }
  )

  it('답이 화면(HTML)으로 와도 목록이 열린 환불을 알려 준다', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 504,
      json: async () => {
        throw new SyntaxError('Unexpected token <')
      },
    })
    const { rerender } = show()
    press(/Refund/)
    await screen.findByText(new RegExp(REFUND_WORDS.en.noAnswer.title))
    expect(onRefunded).toHaveBeenCalledTimes(1)
    rerender(
      <PurchasesSection
        purchases={{ purchases: [held] } as never}
        loading={false}
        locale="en"
        onRefunded={onRefunded}
      />
    )
    expect(screen.getByRole('button', { name: /Check again/ })).toBeEnabled()
  })

  it('같은 문장을 두 번 말하지 않는다', async () => {
    refuse(502, 'refund_unconfirmed')
    show('en', held)
    press(/Check again/)
    await waitFor(() => expect(onRefunded).toHaveBeenCalled())
    expect(screen.getAllByText(new RegExp(REFUND_WORDS.en.unconfirmed.title))).toHaveLength(1)
  })

  it.each([
    ['en', 'refunded'],
    ['ko', '환불됨'],
  ] as const)('%s: 끝난 환불은 만료가 아니라 환불로 보이고 버튼이 없다', (locale, label) => {
    show(locale, { ...pack, remaining: 0, expired: true, refund: 'done' })
    expect(screen.getByText(new RegExp(label))).toBeVisible()
    expect(screen.queryByText(/expired|만료됨/)).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('기다릴 시간을 지어내지 않는다', () => {
    expect(REFUND_WORDS.en.unconfirmed.text).not.toMatch(/minute|hour/)
    expect(REFUND_WORDS.ko.unconfirmed.text).not.toMatch(/분 뒤|시간/)
  })
})

describe('refundProblem — 서버 코드를 쉬운 말로', () => {
  const CODES: Array<[number, string, keyof (typeof REFUND_WORDS)['en']]> = [
    [400, 'partially_used (used=3/12)', 'used'],
    [400, 'partially_used_or_already_refunded', 'changed'],
    [400, 'refund_in_progress', 'changed'],
    [400, 'referral_bonus_used', 'bonusUsed'],
    [400, 'refund_window_expired', 'tooLate'],
    [400, 'already_refunded_or_expired', 'alreadyDone'],
    [502, 'refund_unconfirmed', 'unconfirmed'],
    [500, 'stripe_refund_failed', 'failed'],
    [500, 'refund_claim_failed', 'failed'],
    [500, 'stripe_not_configured', 'failed'],
    [400, 'legacy_purchase_contact_support', 'failed'],
    [429, 'rate_limited', 'tooOften'],
  ]
  it.each(CODES)('%i %s', (status, code, key) => {
    for (const locale of ['en', 'ko'] as const) {
      const words = REFUND_WORDS[locale]
      const said = refundProblem(words, status, code)
      expect(said).toBe(words[key])
      expect(`${said.title} ${said.text}`).not.toMatch(/_|Stripe|undefined/)
      expect(`${said.title} ${said.text}`).not.toMatch(FEE)
    }
  })
})
