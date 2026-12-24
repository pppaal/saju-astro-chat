/**
 * 만 18세가 안 된 사람의 운명 상담 자료 — 나이 줄에 사실 한 마디가 붙고, 결혼 · 만남의 해 순위는 싣지 않는다.
 * 만 18세가 되는 날부터는 예전과 바이트까지 같다. 규칙 문단은 tests/lib/prompts/counselorUnder18.test.ts.
 */
import '../../helpers/rulesForm'
import { describe, expect, it } from 'vitest'
import { buildDestinyContext, counselorDayAnchor } from '@/lib/destiny/counselorContext'
import { buildAgeLine } from '@/lib/destiny/counselorRequest'

const BOTH = { saju: true, astro: true }
const SAJU = { saju: true, astro: false }
const ASTRO = { saju: false, astro: true }

describe('the age line', () => {
  it.each([0, 3, 12, 15, 17])('age %i: the line says so in both languages', (age) => {
    for (const sources of [BOTH, SAJU, ASTRO]) {
      const adult = (lang: 'en' | 'ko') => buildAgeLine(age, sources, lang)
      expect(adult('en')).toMatch(/\)\. They are under 18 today\.$/)
      expect(adult('ko')).toMatch(/\. 오늘 만 18세 미만이다\.$/)
    }
  })

  it.each([18, 19, 42, 80])('age %i: the line is what it always was', (age) => {
    expect(buildAgeLine(age, BOTH, 'en')).toBe(
      `[Age today] ${age} (use as the 'current age' anchor; do not confuse with daeun start ages).`
    )
    expect(buildAgeLine(age, ASTRO, 'ko')).toBe(
      `[오늘 기준 만나이] ${age}세 (한국 ${age + 1}세) — 현재 나이 앵커로 사용.`
    )
  })
})

describe('the ranked years for marrying or meeting someone', () => {
  const TZ = 'America/Chicago'
  const daily = async (birthDate: string, lang: 'en' | 'ko', sources = SAJU) =>
    (
      await buildDestinyContext(
        {
          birthDate,
          birthTime: '14:40',
          gender: 'female',
          timezone: TZ,
          latitude: 41.8781,
          longitude: -87.6298,
        },
        counselorDayAnchor({ year: 2026, month: 12, day: 26 }, TZ),
        lang,
        undefined,
        sources
      )
    ).daily

  it.each([
    ['15 years old', '2011-05-02'],
    ['17 years and 364 days', '2008-12-27'],
  ])('%s: not in the data', async (_, birthDate) => {
    expect(await daily(birthDate, 'en')).not.toContain('LOVE YEARS')
    expect(await daily(birthDate, 'ko')).not.toContain('연애의 해')
    expect(await daily(birthDate, 'en', ASTRO)).not.toContain('LOVE YEARS')
  })

  it.each([
    ['18 today', '2008-12-26'],
    ['42 years old', '1984-08-17'],
  ])('%s: there as before', async (_, birthDate) => {
    expect(await daily(birthDate, 'en')).toContain('## LOVE YEARS (for when to marry')
    expect(await daily(birthDate, 'ko')).toContain('## 연애의 해 (결혼·만남 시기용')
  })
})
