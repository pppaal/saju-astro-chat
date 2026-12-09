/**
 * slimAstroSelf — 일·월식 한 줄 = 한 사건(B2), 솔라 리턴 적용 시작일·다음 회귀일(B3),
 * 판정어 없는 트랜짓 머리말.
 *
 * 식점 하우스는 선택이다(재감사 AC-2·CNS-2, G8): placeUnreliable(출생시각·출생지 미상)이면
 * formatAstroSelf 가 '(House N)' 을 적지 않는다 — 하우스 없는 줄도 싣되 'eclipse@H' /
 * '식점 H' 태그만 뺀다.
 *
 * 날짜는 하나의 타임라인 — 보는 사람의 해(opts.year) 안이면 MM-DD, 아니면 YYYY-MM-DD.
 */
import { describe, it, expect } from 'vitest'
import { slimAstroSelf } from '@/lib/destiny/astroSlim'

const withHouse = [
  '[Upcoming Eclipses — 12개월, 본명 접촉 (orb 3°)]',
  '월식 2026-03-03 total Virgo 12° (House 11): square Saturn 0.07°; square Pluto 0.27°',
  '일식 2026-08-12 total Leo 20° (House 10): conjunction Mercury 0.70°',
  '월식 2027-02-20 penumbral Virgo 1° (House 12): none',
  '',
].join('\n')
const noHouse = withHouse.replace(/ \(House \d+\)/g, '')

describe('slimAstroSelf — eclipses: one line per event, next 12 months', () => {
  it('house present → tag at the end of each event line (EN/KO)', () => {
    const en = slimAstroSelf(withHouse, { locale: 'en', year: 2026 })
    expect(en).toContain('eclipses (next 12 months, natal contacts ≤3°):')
    expect(en).toContain(
      '  03-03 total lunar Virgo 12°: Saturn [square] 0.07°, Pluto [square] 0.27° (eclipse@H11)'
    )
    expect(en).toContain('  08-12 total solar Leo 20°: Mercury [conjunction] 0.70° (eclipse@H10)')
    const ko = slimAstroSelf(withHouse, { locale: 'ko', year: 2026 })
    expect(ko).toContain('일·월식 (향후 12개월, 출생 접촉 ≤3°):')
    expect(ko).toContain(
      '  03-03 개기월식 처녀 12°: 토성 [긴장] 0.07°, 명왕성 [긴장] 0.27° (식점 H11)'
    )
  })

  it('house absent → same lines, no tag (EN/KO)', () => {
    const en = slimAstroSelf(noHouse, { locale: 'en', year: 2026 })
    expect(en).toContain(
      '  03-03 total lunar Virgo 12°: Saturn [square] 0.07°, Pluto [square] 0.27°\n'
    )
    expect(en).not.toMatch(/eclipse@H/)
    const ko = slimAstroSelf(noHouse, { locale: 'ko', year: 2026 })
    expect(ko).toContain('  03-03 개기월식 처녀 12°: 토성 [긴장] 0.07°, 명왕성 [긴장] 0.27°')
    expect(ko).not.toMatch(/식점 H/)
  })

  it('an event in the next calendar year keeps its full date; no contact → none / 없음', () => {
    const en = slimAstroSelf(withHouse, { locale: 'en', year: 2026 })
    expect(en).toContain('  2027-02-20 penumbral lunar Virgo 1°: none (eclipse@H12)')
    const ko = slimAstroSelf(withHouse, { locale: 'ko', year: 2026 })
    expect(ko).toContain('  2027-02-20 반영월식 처녀 1°: 없음 (식점 H12)')
  })

  it('extra natal points (Fortune, Lilith, Chiron) are named in KO as well', () => {
    const block = [
      '[Upcoming Eclipses — 12개월, 본명 접촉 (orb 3°)]',
      '월식 2027-08-17 penumbral Aquarius 24°: square Sun 0.06°; square Fortune 0.79°; square Lilith 2.63°; trine Chiron 1.00°',
      '',
    ].join('\n')
    const en = slimAstroSelf(block, { locale: 'en', year: 2026 })
    expect(en).toContain(
      '2027-08-17 penumbral lunar Aquarius 24°: Sun [square] 0.06°, Fortune [square] 0.79°, Lilith [square] 2.63°, Chiron [trine] 1.00°'
    )
    const ko = slimAstroSelf(block, { locale: 'ko', year: 2026 })
    expect(ko).toContain('포르투나 [긴장] 0.79°')
    expect(ko).toContain('릴리스 [긴장] 2.63°')
    expect(ko).toContain('카이런 [조화] 1.00°')
    expect(ko).not.toMatch(/Fortune|Lilith|Chiron/)
  })
})

describe('slimAstroSelf — solar return in force (B3)', () => {
  const sr = [
    '[Solar Return — in force since 2025-12-31, next 2026-12-31]',
    'Asc: Aries 3°',
    "Sun in Capricorn 9°41', House 10",
    "Venus in Capricorn 2°10', House 10",
    "Mars in Capricorn 20°05', House 10",
    "Saturn in Pisces 25°00', House 12",
    '',
  ].join('\n')

  it('names the date the SR took force and the next return on the same timeline', () => {
    const en = slimAstroSelf(sr, { locale: 'en', year: 2026 }).trim()
    expect(en).toBe(
      'solar return in force since 2025-12-31, next 12-31 (H#=SR-chart house): ASC Aries, Sun H10, stellium H10 (Sun·Venus·Mars), Saturn H12'
    )
    const ko = slimAstroSelf(sr, { locale: 'ko', year: 2026 })
    expect(ko).toMatch(/^태양회귀 2025-12-31부터 적용 중, 다음 12-31 \(H#=회귀차트 하우스\): /)
  })

  it('chart masked (birth place unknown) → dates only', () => {
    const masked = [
      '[Solar Return — in force since 2026-03-09, next 2027-03-10]',
      'Sun in Pisces 18°',
      'Saturn in Aries 5°',
      '',
    ].join('\n')
    expect(slimAstroSelf(masked, { locale: 'en', year: 2026 }).trim()).toBe(
      'solar return in force since 03-09, next 2027-03-10'
    )
    expect(slimAstroSelf(masked, { locale: 'ko', year: 2026 }).trim()).toBe(
      '태양회귀 03-09부터 적용 중, 다음 2027-03-10'
    )
  })
})

describe('slimAstroSelf — transit header carries no verdict word', () => {
  it("'transits (orb≤3°):' / '트랜짓 (오브≤3°):', never 'strong' / '강한'", () => {
    const block = [
      '[Current transits — 행성 (오늘) → natal, 2026-12-07]',
      "Saturn (transit) in Aries Square natal Uranus in Capricorn (Orb: 1°12')",
      '',
    ].join('\n')
    const en = slimAstroSelf(block, { locale: 'en', year: 2026 })
    const ko = slimAstroSelf(block, { locale: 'ko', year: 2026 })
    expect(en.trim()).toBe('transits (orb≤3°):\n  Saturn(t) [square] Uranus 1.2°')
    expect(ko.startsWith('트랜짓 (오브≤3°):\n')).toBe(true)
    expect(en).not.toMatch(/strong/i)
    expect(ko).not.toMatch(/강한/)
  })
})
