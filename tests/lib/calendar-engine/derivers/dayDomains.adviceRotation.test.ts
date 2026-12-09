/**
 * 분야 카드 첫 문장 — 날짜를 섞어 회전(캘린더 감사 ai-text-19). ADVICE 키가 (십신 분류,
 * 분야)뿐이라 같은 분류의 날이면 한 달 내내 같은 첫 문장이 반복됐다.
 * 그리고 아침 푸시의 'Today feels rewarding steadiness' 비문.
 */
import { describe, it, expect } from 'vitest'
import { deriveDayDomains } from '@/lib/calendar-engine/derivers/dayDomains'
import { buildDailyFortuneMessage } from '@/lib/push/dailyFortuneMessage'

describe('dayDomains advice rotates by date', () => {
  it('the same category gets more than one first sentence across a month', () => {
    const firsts = new Set<string>()
    for (let d = 1; d <= 31; d++) {
      const r = deriveDayDomains({
        iljinSibsin: '정재',
        sex: '여',
        scoreBand: 'mid',
        seed: 7,
        daySalt: d,
      })!
      firsts.add(r.domains.find((x) => x.key === 'money')!.bodyEn.split(/[.—]/)[0])
    }
    expect(firsts.size).toBeGreaterThan(2)
  })

  it('without daySalt the pick is unchanged (same person, same day)', () => {
    const a = deriveDayDomains({ iljinSibsin: '정재', sex: '여', scoreBand: 'mid', seed: 7 })!
    const b = deriveDayDomains({ iljinSibsin: '정재', sex: '여', scoreBand: 'mid', seed: 7 })!
    expect(a).toEqual(b)
  })
})

describe('morning push moods read as English after "Today feels"', () => {
  it('no "Today feels rewarding steadiness"', () => {
    for (let d = 1; d <= 60; d++) {
      const date = new Date(Date.UTC(2026, 0, d))
      const msg = buildDailyFortuneMessage({ birthDate: '1995-02-09', date, locale: 'en' })
      expect(msg.body).not.toMatch(/Today feels rewarding/)
    }
  })
})
