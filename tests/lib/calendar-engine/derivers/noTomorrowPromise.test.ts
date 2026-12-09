/**
 * "내일이 더 낫다/내일로 미뤄" 류 문장은 다음 날을 보지 않고 고른다 — 다음 날이 더 낮은
 * 조심·피할 날이어도 내일을 권했다(캘린더 감사 ai-text-08). 다음 날 점수를 모르는 풀
 * (한 줄·큰 날 의미·아침 푸시)엔 내일 약속을 두지 않는다. 다음 날 점수를 아는 하루
 * 후크는 tomorrowBetter 로 거른다(dayShareHook 테스트).
 */
import { describe, it, expect } from 'vitest'
import { ONE_LINE_POOL } from '@/components/calendar/adapters/toDay'
import { toneMeaningFor } from '@/lib/calendar-engine/derivers/toneMeaning'
import { buildDailyFortuneMessage } from '@/lib/push/dailyFortuneMessage'

const EN = /\btomorrow\b|tomorrow-you|wait a day\b/i
const KO = /내일|하루 미뤄|하루 미루/

describe('no tomorrow promise where the next day is unknown', () => {
  it('day one-line pools', () => {
    for (const k of Object.keys(ONE_LINE_POOL) as Array<keyof typeof ONE_LINE_POOL>) {
      expect(ONE_LINE_POOL[k].en.filter((l) => EN.test(l))).toEqual([])
      expect(ONE_LINE_POOL[k].ko.filter((l) => KO.test(l))).toEqual([])
    }
  })

  it('key-day meaning pools', () => {
    const hits: string[] = []
    for (const tone of ['positive', 'negative', 'neutral'] as const)
      for (let seed = 0; seed < 40; seed++)
        for (let d = 1; d <= 31; d++) {
          const en = toneMeaningFor(tone, d, 'en', seed)
          const ko = toneMeaningFor(tone, d, 'ko', seed)
          if (EN.test(en)) hits.push(en)
          if (KO.test(ko)) hits.push(ko)
        }
    expect([...new Set(hits)]).toEqual([])
  })

  it('morning push on a clash day (1995-02-09 x 2026-06-08)', () => {
    const date = new Date(Date.UTC(2026, 5, 8))
    const en = buildDailyFortuneMessage({ birthDate: '1995-02-09', date, locale: 'en' })
    const ko = buildDailyFortuneMessage({ birthDate: '1995-02-09', date, locale: 'ko' })
    expect(en.body).not.toMatch(EN)
    expect(ko.body).not.toMatch(KO)
  })
})
