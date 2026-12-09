/**
 * 월 공유 헤드라인 — 단어 중간에서 자르지 않는다(캘린더 감사 ai-text-11). 예전엔
 * .slice(0, 260) 이라 "…carries the most weight — one ac" 처럼 잘린 문장이 공유됐다.
 * 그리고 총평 테마의 위계 용어가 "Jupiter in at its best" 처럼 깨졌다.
 */
import { describe, it, expect } from 'vitest'
import { trimHeadline } from '@/lib/share/trimHeadline'
import { themePhrase } from '@/lib/calendar-engine/derivers/monthSummary'

const LONG =
  'December reads a careful month. Supporting and opposing currents both run under it, ' +
  'so lean on what flows and ease off where it jams. The best day is 12/14, when Jupiter ' +
  'carries the most weight — one action there goes far. Hold big decisions and moves near ' +
  '12/16 and 12/22, and keep spending modest through the middle of the month.'

describe('trimHeadline', () => {
  it('keeps short text as is', () => {
    expect(trimHeadline('A short line.', 260)).toBe('A short line.')
  })

  it('cuts at the last sentence end and adds an ellipsis', () => {
    const out = trimHeadline(LONG, 260)
    expect(out.length).toBeLessThanOrEqual(262)
    expect(out.endsWith('…')).toBe(true)
    expect(out).toMatch(/goes far\. …$/)
  })

  it('falls back to a word boundary when there is no sentence end', () => {
    const words = Array.from({ length: 80 }, (_, i) => `word${i}`).join(' ')
    const out = trimHeadline(words, 100)
    expect(out.endsWith('…')).toBe(true)
    expect(
      out
        .slice(0, -1)
        .trimEnd()
        .split(' ')
        .every((w) => /^word\d+$/.test(w))
    ).toBe(true)
  })

  it('KO: cuts after 요./다.', () => {
    const ko =
      '이번 달은 조심스러운 달이에요. 받쳐주는 기운과 거스르는 기운이 함께 깔렸어요. ' +
      '가'.repeat(300)
    expect(trimHeadline(ko, 120)).toBe(
      '이번 달은 조심스러운 달이에요. 받쳐주는 기운과 거스르는 기운이 함께 깔렸어요. …'
    )
  })
})

describe('themePhrase dignity words', () => {
  it('reads "Jupiter at its best", not "Jupiter in at its best"', () => {
    expect(themePhrase('Jupiter in Exaltation (Cancer) — is honored and elevated')).toBe(
      'Jupiter at its best'
    )
    expect(themePhrase('Mars in Detriment (Taurus)')).toBe('Mars out of place')
    expect(themePhrase('Saturn in Fall (Aries)')).toBe('Saturn weakened')
    expect(themePhrase('Venus in Domicile (Libra)')).toBe('Venus at home')
  })
})
