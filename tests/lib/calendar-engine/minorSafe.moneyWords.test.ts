/**
 * 미성년(만 19세 미만) 카피 — 대출·보증·계약·내기·빚·상사·연봉 표현을 거른다
 * (캘린더 감사 ai-text-14). TOKEN_EN 에 이 어휘가 없어 14세 사용자에게 "contract",
 * "guarantee", "loan", "big bets" 가 그대로 나갔고, 도박은 'a bet with friends' 로 바뀌었다.
 */
import { describe, it, expect } from 'vitest'
import { deepMinorSafe, minorSafeText } from '@/lib/calendar-engine/minorSafe'
import { deriveDayDomains } from '@/lib/calendar-engine/derivers/dayDomains'
import { deriveDayActions } from '@/lib/calendar-engine/derivers/dayActions'
import { SAJU_ASTRO_MAPPINGS } from '@/lib/calendar-engine/data/saju-astro-mapping'

const BAN_EN =
  /\b(contracts?|guarantee[sd]?|guarantor|loans?|lending|debts?|co-?sign\w*|boss|salary|bets?|betting|gambl\w*)\b/i
// 명사 '빚'만 — 동사 '빚다'(손으로 빚는 산출)는 돈 얘기가 아니다(calendar-fix 리뷰 3번).
const BAN_KO = /계약|보증|대출|빚(?!는|어|다|고)|연봉|도박|베팅/

const SIBSIN = ['비견', '겁재', '식신', '상관', '정재', '편재', '정관', '편관', '정인', '편인']
const NEG = {
  transits: [
    { body: 'Venus', aspect: 'square', polarity: -2 },
    { body: 'Jupiter', aspect: 'square', polarity: -2 },
    { body: 'Mars', aspect: 'square', polarity: -2 },
  ],
  shinsal: [],
  crossActivations: [],
}

function enStrings(v: unknown, en = false, out: string[] = []): string[] {
  if (typeof v === 'string') {
    if (en) out.push(v)
  } else if (Array.isArray(v)) v.forEach((x) => enStrings(x, en, out))
  else if (v && typeof v === 'object')
    for (const [k, val] of Object.entries(v)) enStrings(val, /En$/.test(k) ? true : en, out)
  return out
}

describe('minor-safe money and contract words (TEEN)', () => {
  it('day area cards and actions carry none of them after the filter', () => {
    const hits = new Set<string>()
    for (const s of SIBSIN)
      for (const band of ['good', 'mid', 'low'] as const)
        for (const sex of ['남', '여'])
          for (let seed = 0; seed < 12; seed++)
            for (const evidence of [undefined, NEG]) {
              const dom = deepMinorSafe(
                deriveDayDomains({ iljinSibsin: s, sex, scoreBand: band, seed, evidence }),
                false
              )
              const act = deepMinorSafe(
                deriveDayActions({ iljinSibsin: s, scoreBand: band, seed }),
                false
              )
              for (const t of [...enStrings(dom), ...enStrings(act)]) {
                const m = t.match(BAN_EN)
                if (m) hits.add(m[0].toLowerCase())
              }
            }
    expect([...hits]).toEqual([])
  })

  it('cross meanings carry none of them after the filter', () => {
    const hits = new Set<string>()
    for (const m of SAJU_ASTRO_MAPPINGS) {
      const en = minorSafeText(m.meaning.en, 'en').match(BAN_EN)
      const ko = minorSafeText(m.meaning.ko, 'ko').match(BAN_KO)
      if (en) hits.add(en[0].toLowerCase())
      if (ko) hits.add(ko[0])
    }
    expect([...hits]).toEqual([])
  })

  it('gambling no longer becomes a bet with friends', () => {
    expect(minorSafeText('skip gambling and betting', 'en')).not.toMatch(/bet/i)
  })
})
