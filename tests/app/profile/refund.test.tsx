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

function show(locale: 'en' | 'ko' = 'en', p = pack) {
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

  it('확인되지 않은 환불은 다시 누를 수 있다 — 이어서 끝낸다', async () => {
    refuse(502, 'refund_unconfirmed')
    const { rerender } = show()
    press(/Refund/)
    await screen.findByText(new RegExp(REFUND_WORDS.en.unconfirmed.title))
    // 다시 읽은 목록에서는 크레딧이 빠져 있다.
    rerender(
      <PurchasesSection
        purchases={{ purchases: [{ ...pack, remaining: 0, expired: true }] } as never}
        loading={false}
        locale="en"
        onRefunded={onRefunded}
      />
    )
    answer(200, { data: { refundAmount: 999, currency: 'usd' } })
    press(/Check again/)
    await waitFor(() => expect(window.alert).toHaveBeenCalled())
    expect(JSON.parse(mockFetch.mock.calls[1][1].body)).toEqual({ purchaseId: 'pack-1' })
    expect(screen.queryByRole('button', { name: /Check again/ })).toBeNull()
  })
})

describe('refundProblem — 서버 코드를 쉬운 말로', () => {
  const CODES: Array<[number, string, keyof (typeof REFUND_WORDS)['en']]> = [
    [400, 'partially_used (used=3/12)', 'used'],
    [400, 'partially_used_or_already_refunded', 'used'],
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
