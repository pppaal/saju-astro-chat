/**
 * 큰 날 의미 문구 — 보장처럼 들리는 돈·결정 표현과 'Good day · a good day to …' 반복을
 * 없앤다(캘린더 감사 ai-text-17). 'returns doubled', 'no regrets', 'sign and seal',
 * 'a good day to talk money' 가 키데이 목록에 그대로 나갔다.
 */
import { describe, it, expect } from 'vitest'
import { toneMeaningFor } from '@/lib/calendar-engine/derivers/toneMeaning'

const BAN_EN = /doubled|no regrets|sign and seal|\bgood day\b/i
const BAN_KO = /두 배로|후회 없는|도장 찍기|좋은 날$/

describe('toneMeaning positive pool', () => {
  it('has no guarantee-like money/decision phrases and no repeated "good day"', () => {
    const hits = new Set<string>()
    for (let seed = 0; seed < 40; seed++)
      for (let d = 1; d <= 31; d++) {
        const en = toneMeaningFor('positive', d, 'en', seed)
        const ko = toneMeaningFor('positive', d, 'ko', seed)
        if (BAN_EN.test(en)) hits.add(en)
        if (BAN_KO.test(ko)) hits.add(ko)
      }
    expect([...hits]).toEqual([])
  })

  it('keeps 31 distinct lines per language (no doubling in a month)', () => {
    for (const lang of ['en', 'ko'] as const) {
      const lines = new Set(
        Array.from({ length: 31 }, (_, i) => toneMeaningFor('positive', i + 1, lang, 0))
      )
      expect(lines.size).toBe(31)
    }
  })
})
