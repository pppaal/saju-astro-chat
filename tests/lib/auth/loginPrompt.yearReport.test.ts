/**
 * /2027 로그인 안내(성장 계획 #1) — 'Sign in to unlock your full 2027' + '25 credits, covered by the
 * $9.99 pack. Your free preview stays.' 숫자는 설정에서만(CREDIT_COSTS.yearReport · pricing.ts 의 팩).
 * 기대값도 pricing.ts(CREDIT_PACKS)에서 따로 계산한다 — 가격표가 바뀌어도 같은 규칙을 본다.
 */
import { describe, it, expect } from 'vitest'
import {
  loginContextForApiPath,
  loginPromptCopy,
  yearReportPromptCopy,
} from '@/lib/auth/loginPrompt'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { FUNNEL_EVENT_CONTEXTS } from '@/lib/metrics/funnelEventTypes'

const grid = Object.values(CREDIT_PACKS)
  .filter((p) => !p.firstPurchaseOnly)
  .sort((a, b) => a.credits - b.credits)
const cover = (credits: number) => grid.find((p) => p.credits >= credits)!

describe('year_report login prompt', () => {
  const price = CREDIT_COSTS.yearReport
  const pack = cover(price)

  it('EN: price and covering pack come from pricing.ts, preview stays', () => {
    const en = loginPromptCopy('year_report', 'en')
    expect(en.title).toBe(`Sign in to unlock your full ${YEAR_REPORT_TARGET_YEAR}`)
    expect(en.body).toBe(
      `${price} credits, covered by the $${pack.pricing.usd.toFixed(2)} pack. Your free preview stays.`
    )
    expect(en.note).toBe('One time. No subscription.')
    expect(`${en.title} ${en.body} ${en.note}`).not.toMatch(/[\uac00-\ud7a3]/)
  })

  it('today that reads the approved sentence exactly (25 credits · $9.99 pack)', () => {
    // 오늘 설정값 확인용 — 가격 · 팩이 바뀌면 이 줄만 바꾸면 되고, 위 테스트가 규칙을 지킨다.
    if (price === 25 && pack.pricing.usd === 9.99 && YEAR_REPORT_TARGET_YEAR === 2027) {
      const en = loginPromptCopy('year_report', 'en')
      expect(`${en.title}: ${en.body}`).toBe(
        'Sign in to unlock your full 2027: 25 credits, covered by the $9.99 pack. Your free preview stays.'
      )
    }
  })

  it('KO pair uses the KRW price of the same pack', () => {
    const ko = loginPromptCopy('year_report', 'ko')
    expect(ko.title).toBe(`로그인하고 ${YEAR_REPORT_TARGET_YEAR} 전체 열기`)
    expect(ko.body).toContain(`${price}크레딧`)
    expect(ko.body).toContain(`₩${pack.pricing.krw.toLocaleString('ko-KR')} 팩`)
    expect(ko.body).toContain('무료 미리보기는 그대로')
  })

  it('in-app browsers get the same text (no saved-question promise to drop)', () => {
    expect(loginPromptCopy('year_report', 'en', { inApp: true })).toEqual(
      loginPromptCopy('year_report', 'en')
    )
  })

  it('never mentions counselor questions or the signup bonus', () => {
    for (const l of ['en', 'ko'] as const) {
      const c = loginPromptCopy('year_report', l)
      expect(`${c.body} ${c.note}`).not.toMatch(/counselor|question|free credits|상담|질문/)
    }
  })

  it('drops only the pack clause when no grid pack covers the price', () => {
    const tooBig = grid[grid.length - 1].credits + 1
    const en = yearReportPromptCopy('en', tooBig, 2027)
    expect(en.body).toBe(`${tooBig} credits. Your free preview stays.`)
    expect(yearReportPromptCopy('ko', tooBig, 2027).body).toBe(
      `${tooBig}크레딧이에요. 무료 미리보기는 그대로 남아요.`
    )
  })

  it('a 401 from the purchase route opens the same prompt; sub-routes stay generic', () => {
    expect(loginContextForApiPath('/api/year-report')).toBe('year_report')
    expect(loginContextForApiPath('/api/year-report?x=1')).toBe('year_report')
    expect(loginContextForApiPath('/api/year-report/abc/share')).toBe('generic')
    expect(loginContextForApiPath('/api/year-report/abc/ics')).toBe('generic')
  })

  it('the funnel event route accepts the new context', () => {
    expect(FUNNEL_EVENT_CONTEXTS).toContain('year_report')
  })
})
