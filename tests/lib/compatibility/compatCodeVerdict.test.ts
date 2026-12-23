/**
 * 궁합 코드 판정 — 밴드 판정 SSOT(compatBandVerdict)와 끌림/마찰 고르기(compatCodeVerdict) 단위 테스트.
 * 천체력 없이 사주 기둥만으로 buildCompatReport 를 돌린다(점성 쪽은 parity real 테스트가 잠근다).
 */
import { describe, it, expect } from 'vitest'
import {
  compatBandTotal,
  compatVerdictText,
  compatVerdictTier,
} from '@/lib/compatibility/compatBandVerdict'
import {
  buildCompatCodeVerdict,
  formatCompatCodeVerdict,
} from '@/lib/compatibility/compatCodeVerdict'
import { buildCompatReport } from '@/lib/compatibility/compatReport'

const P = (s: string) => s.split(' ').map((x) => ({ stem: x[0], branch: x[1] }))

describe('compatBandVerdict', () => {
  it('band total = rounded mean of the bars present; null when none', () => {
    expect(compatBandTotal(null)).toBeNull()
    expect(compatBandTotal({})).toBeNull()
    expect(compatBandTotal({ eastern_hap: 60, eastern_chung: 85 })).toBe(73)
    expect(
      compatBandTotal({
        eastern_hap: 100,
        eastern_chung: 70,
        elements_match: 40,
        synastry_harmonic: 80,
        synastry_tension: 60,
      })
    ).toBe(70)
  })
  it('verdict tiers at 90 / 75 / 60 / 45 with ko/en labels', () => {
    expect([90, 89, 75, 74, 60, 59, 45, 44].map(compatVerdictTier)).toEqual([
      'profound',
      'complementary',
      'complementary',
      'moderate',
      'moderate',
      'challenging',
      'challenging',
      'apart',
    ])
    expect(compatVerdictText(52, 'en')).toBe('Challenging — mind the friction zones')
    expect(compatVerdictText(80, 'ko')).toBe('다른 결이 서로 보완 — 깊되 살짝 자극도')
  })
})

describe('compatCodeVerdict (saju side)', () => {
  // A 일주 庚午, B 일주 甲子 — 두 일지 子午 충, 일간 庚→甲 극.
  const pillarsA = P('庚午 辛巳 庚午 癸未')
  const pillarsB = P('戊辰 壬戌 甲子 丙寅')
  const report = buildCompatReport({
    astroA: null,
    astroB: null,
    pillarsA,
    pillarsB,
    genderA: 'female',
    genderB: 'male',
    lang: 'en',
  })

  it('day-seat clash is the top friction; total/verdict come from the same band as the chart', () => {
    const v = buildCompatCodeVerdict({
      report,
      lang: 'en',
      scope: 'saju',
      nameA: 'Ann',
      nameB: 'Ben',
      genderA: 'female',
      genderB: 'male',
      pillarsA,
      pillarsB,
    })
    expect(v.total).toBe(compatBandTotal(report.band))
    expect(v.verdict).toBe(compatVerdictText(v.total as number, 'en'))
    expect(v.frictions[0].text).toMatch(
      /^Your spouse seats collide \(Ann day 午 \+ Ben day 子 clash\)/
    )
    expect(v.bonds.every((b) => b.system === 'saju')).toBe(true)
    // 한 체계만이면 '두 체계가 같은 말' 줄이 없다.
    expect(v.agree).toBeNull()
    const text = formatCompatCodeVerdict(v, 'en')
    expect(text.split('\n')[0]).toBe('== Reading (decided in code) ==')
    expect(text).toContain('[VERDICT · saju side only] ')
    expect(text).not.toContain('[BOTH SYSTEMS AGREE ON]')
  })

  it("day masters that are each other's partner star are a bond, not a friction", () => {
    // A 남 庚(금), B 여 甲(목) — 금극목: A 에게 B 는 재성, B 에게 A 는 관성(둘 다 배우자 별).
    const v = buildCompatCodeVerdict({
      report: buildCompatReport({
        astroA: null,
        astroB: null,
        pillarsA,
        pillarsB,
        genderA: 'male',
        genderB: 'female',
        lang: 'en',
      }),
      lang: 'en',
      scope: 'saju',
      nameA: 'Ann',
      nameB: 'Ben',
      genderA: 'male',
      genderB: 'female',
    })
    expect(v.bonds.map((b) => b.text).join('\n')).toMatch(
      /^You are each other's classic partner star \(Metal shapes Wood\)/m
    )
    expect(v.frictions.map((b) => b.text).join('\n')).not.toMatch(/presses on/)
  })

  it('KO lines pick the right particle for Hangul names', () => {
    const v = buildCompatCodeVerdict({
      report: buildCompatReport({
        astroA: null,
        astroB: null,
        pillarsA,
        pillarsB,
        genderA: 'female',
        genderB: 'male',
        lang: 'ko',
      }),
      lang: 'ko',
      scope: 'saju',
      nameA: '지은',
      nameB: '민호',
      genderA: 'female',
      genderB: 'male',
    })
    const all = [...v.bonds, ...v.frictions].map((x) => x.text).join('\n')
    expect(all).toContain('지은의 본바탕이 민호를 누르는 쪽이에요')
    expect(all).toContain('지은이 지시하거나')
    expect(formatCompatCodeVerdict(v, 'ko')).toContain('[총평 · 사주 쪽만] ')
  })

  it('no inputs → empty block', () => {
    const v = buildCompatCodeVerdict({
      report: buildCompatReport({ astroA: null, astroB: null, pillarsA: null, pillarsB: null }),
      lang: 'en',
      scope: 'both',
    })
    expect(formatCompatCodeVerdict(v, 'en')).toBe('')
  })
})
