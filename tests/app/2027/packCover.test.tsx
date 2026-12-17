/**
 * /2027 가격 옆 실제 돈 한 줄 — pricing.ts(CREDIT_PACKS)에서만 읽는다. /pricing 그리드의 팩(첫 구매 전용
 * starter 제외) 중 리포트 가격 이상을 담는 가장 작은 팩. 표시만 — 가격 · 팩 · 결제는 그대로.
 * 기대값도 CREDIT_PACKS 에서 계산한다(가격표가 바뀌어도 테스트가 같은 규칙을 본다).
 */
import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { YEAR_REPORT_PRICE_CREDITS } from '@/lib/destiny/yearReport/config'
import { packCoverLine, smallestGridPackCovering } from '@/app/2027/packCover'
import { yearLandingCopy } from '@/app/2027/yearLandingCopy'

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated' }) }))
vi.mock('@/contexts/LoginModalContext', () => ({ useLoginModal: () => ({ showLogin: vi.fn() }) }))
vi.mock('@/lib/api/ApiClient', () => ({ apiFetch }))

import UnlockYearReport from '@/app/2027/UnlockYearReport'

const grid = Object.values(CREDIT_PACKS)
  .filter((p) => !p.firstPurchaseOnly)
  .sort((a, b) => a.credits - b.credits)
const expectedFor = (credits: number) => grid.find((p) => p.credits >= credits)!

describe('smallestGridPackCovering', () => {
  it('picks the smallest /pricing-grid pack that covers the report price', () => {
    const want = expectedFor(YEAR_REPORT_PRICE_CREDITS)
    const got = smallestGridPackCovering(YEAR_REPORT_PRICE_CREDITS)
    expect(got?.id).toBe(want.id)
    expect(got!.credits).toBeGreaterThanOrEqual(YEAR_REPORT_PRICE_CREDITS)
    // 그보다 작은 그리드 팩은 모자란다.
    for (const p of grid.filter((x) => x.credits < want.credits))
      expect(p.credits).toBeLessThan(YEAR_REPORT_PRICE_CREDITS)
  })

  it('never offers the first-purchase-only starter pack (not on the /pricing grid)', () => {
    for (let c = 1; c <= grid[grid.length - 1].credits; c++) {
      expect(smallestGridPackCovering(c)?.firstPurchaseOnly).not.toBe(true)
    }
  })

  it('no pack line when nothing covers it (or the price is not positive)', () => {
    expect(smallestGridPackCovering(grid[grid.length - 1].credits + 1)).toBeNull()
    expect(smallestGridPackCovering(0)).toBeNull()
    expect(packCoverLine('en', Number.NaN)).toBeNull()
  })
})

describe('packCoverLine', () => {
  it('EN: dollars from pricing.usd; KO: won from pricing.krw', () => {
    const p = expectedFor(YEAR_REPORT_PRICE_CREDITS)
    expect(packCoverLine('en', YEAR_REPORT_PRICE_CREDITS)).toBe(
      `Covered by the $${p.pricing.usd.toFixed(2)} pack (${p.credits} credits)`
    )
    expect(packCoverLine('ko', YEAR_REPORT_PRICE_CREDITS)).toBe(
      `₩${p.pricing.krw.toLocaleString('ko-KR')} 팩(${p.credits}크레딧)이면 충분해요`
    )
  })

  it('the /2027 landing copy carries it next to the credit price (price itself unchanged)', () => {
    const c = yearLandingCopy('en', 2027, YEAR_REPORT_PRICE_CREDITS)
    expect(c.price).toBe(`${YEAR_REPORT_PRICE_CREDITS} credits, one time`)
    expect(c.priceCover).toBe(packCoverLine('en', YEAR_REPORT_PRICE_CREDITS))
    expect(c.priceCover).toMatch(/^Covered by the \$\d+\.\d{2} pack \(\d+ credits\)$/)
  })
})

describe('UnlockYearReport (/2027 preview pay card)', () => {
  it('shows the dollar line under the unlock button without calling any API', () => {
    render(
      <UnlockYearReport
        lang="en"
        price={YEAR_REPORT_PRICE_CREDITS}
        year={2027}
        inside={['Every stretch']}
        birth={{
          birthDate: '1992-03-14',
          birthTime: '08:30',
          birthTimeUnknown: false,
          gender: 'female',
          latitude: 30.2672,
          longitude: -97.7431,
          timezone: 'America/Chicago',
          birthCityUnknown: false,
        }}
        viewerTz="America/Chicago"
      />
    )
    expect(
      screen.getByRole('button', { name: `Unlock for ${YEAR_REPORT_PRICE_CREDITS} credits` })
    ).toBeInTheDocument()
    expect(screen.getByTestId('year-price-cover')).toHaveTextContent(
      packCoverLine('en', YEAR_REPORT_PRICE_CREDITS)!
    )
    expect(apiFetch).not.toHaveBeenCalled()
  })
})
