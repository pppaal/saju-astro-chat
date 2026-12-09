/**
 * 건강 카드는 사고·부상·운전·날카로운 도구·통증을 예고하지 않는다(캘린더 감사 ai-text-05,
 * toneMeaning 머리말의 '건강 공포 금지'). 느린 행성 사각만으로도 거의 매일 주의 본문이 떠,
 * 좋은 날에도 "사고 조심" 이 나왔다.
 */
import { describe, it, expect } from 'vitest'
import { deriveDayDomains } from '@/lib/calendar-engine/derivers/dayDomains'

const SIBSIN = ['비견', '겁재', '식신', '상관', '정재', '편재', '정관', '편관', '정인', '편인']
const BANDS = ['good', 'mid', 'low'] as const
const BAN_EN = /accident|injur|driving|sharp tool|\bhurt\b|\bpain\b/i
const BAN_KO = /사고|부상|다치|운전|날카로운|통증/

const NEG = {
  transits: [
    { body: 'Mars', aspect: 'square', polarity: -2 },
    { body: 'Saturn', aspect: 'square', polarity: -2 },
  ],
  shinsal: [],
  crossActivations: [],
}

describe('dayDomains health copy (ai-text-05)', () => {
  it('never predicts accidents, injury, driving, sharp tools or pain', () => {
    const hits = new Set<string>()
    for (const s of SIBSIN)
      for (const band of BANDS)
        for (let seed = 0; seed < 16; seed++)
          for (const evidence of [undefined, NEG]) {
            const r = deriveDayDomains({
              iljinSibsin: s,
              sex: '여',
              scoreBand: band,
              seed,
              evidence,
            })
            const h = r?.domains.find((d) => d.key === 'health')
            if (!h) continue
            if (BAN_EN.test(h.bodyEn)) hits.add(h.bodyEn)
            if (BAN_KO.test(h.body)) hits.add(h.body)
          }
    expect([...hits]).toEqual([])
  })
})
