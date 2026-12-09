/**
 * 마찰 카드가 2개 이상인 순풍 밴드 날 — 머리말이 "세게 밀어붙여라" 가 아니다(캘린더 감사
 * ai-text-10).
 */
import { describe, it, expect } from 'vitest'
import { deriveDayDomains } from '@/lib/calendar-engine/derivers/dayDomains'

describe('dayDomains band note (ai-text-10)', () => {
  it('a good-band day with 2+ friction cards does not say push hard / go all in', () => {
    for (let seed = 0; seed < 12; seed++) {
      const r = deriveDayDomains({
        iljinSibsin: '정재',
        sex: '여',
        scoreBand: 'good',
        seed,
        ko: false,
        evidence: {
          transits: [
            { body: 'Mars', aspect: 'square', polarity: -3 },
            { body: 'Saturn', aspect: 'square', polarity: -3 },
          ],
          shinsal: [],
          crossActivations: [],
        },
      })!
      const friction = r.domains.filter((d) =>
        /friction|strain|tires|rough|stall|drag/i.test(d.bodyEn)
      )
      expect(friction.length).toBeGreaterThanOrEqual(2)
      expect(r.bandNoteEn).not.toMatch(/push hard|go all in/i)
    }
  })

  it('a clean good-band day keeps the tailwind note', () => {
    const r = deriveDayDomains({ iljinSibsin: '정재', sex: '여', scoreBand: 'good', ko: false })!
    expect(r.bandNoteEn).toMatch(/tailwind|at your back|has your back/i)
  })
})
