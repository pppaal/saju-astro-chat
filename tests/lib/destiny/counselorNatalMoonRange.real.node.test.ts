/**
 * 상담사 본명 달 — 출생시각 미상이면 정오 값 하나 대신 출생일 하루 범위를 싣는다(R2).
 *
 * 달은 하루 12–15° 움직여 정오 앵커 하나로는 사인도 틀릴 수 있다. 미상이면
 *   'Moon~ <00:00 위치>–<23:59 위치> over the birth day (noon <12:00 위치>)'
 * 로 범위 그 자체를 적고(판정 없음), 달이 낀 본명 각 줄엔 '~' 를 붙이며, 범례가 '~' 를 설명한다.
 * 시각을 알면 예전 그대로(범위·'~' 없음). 각 묶음 이름은 'natal tight/wide'(V1).
 *
 * 전역 setup 이 swisseph 를 모킹하므로 unmock 하고 node 에서 돈다(tests/helpers/realEphemeris.ts).
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildWholeContext: buildDestinyContext } = await import('../../helpers/wholeContext')
const { moonRangeOverBirthDay, formatMoonPoint } = await import('@/lib/destiny/natalMoonRange')

type Birth = Parameters<typeof buildDestinyContext>[0]
const ASTRO_ONLY = { saju: false, astro: true }
const NOW = new Date(Date.UTC(2026, 11, 7, 12))
const SEOUL = { timezone: 'Asia/Seoul', latitude: 37.5665, longitude: 126.978 }
// 1988-08-08 서울, 시각 미상 — 그날 달은 쌍둥이 → 게 로 사인을 넘는다.
const C: Birth = {
  birthDate: '1988-08-08',
  birthTime: '12:00',
  birthTimeUnknown: true,
  gender: 'female',
  ...SEOUL,
}
const A: Birth = { birthDate: '1990-05-15', birthTime: '14:30', gender: 'female', ...SEOUL }

describeRealEphemeris('counselor natal Moon range when birth time is unknown (R2)', () => {
  it('moonRangeOverBirthDay: local 00:00 / 23:59 / 12:00 positions', () => {
    const r = moonRangeOverBirthDay({
      year: 1988,
      month: 8,
      date: 8,
      ...SEOUL,
      timeZone: SEOUL.timezone,
    })
    expect(r).not.toBeNull()
    expect(formatMoonPoint(r!.start)).toBe("Gemini 19°32'")
    expect(formatMoonPoint(r!.end)).toBe("Cancer 2°08'")
    expect(formatMoonPoint(r!.noon)).toBe("Gemini 25°52'")
  })

  it('EN: range line, ~ on Moon aspects, legend explains ~, V1 group names', async () => {
    const { stable, daily } = await buildDestinyContext(C, NOW, 'en', undefined, ASTRO_ONLY)
    expect(stable).toContain(
      "  Moon~ Gemini 19°32'–Cancer 2°08' over the birth day (noon Gemini 25°52'; ~83% of the day in Gemini)"
    )
    // 사인이 바뀌는 날이라 위계 태그를 달지 않는다.
    expect(stable).not.toMatch(/^ {2}Moon~ .*\[(domicile|exaltation|detriment|fall)\]/m)
    expect(stable).toContain('natal tight (0-2°):')
    expect(stable).toContain('natal wide (2-5°):')
    expect(stable).toContain('  ~Moon [opposition] Saturn 0.4°')
    // 출생일 하루 동안 0.5°/일 이상 움직이는 점(태양·수성·금성)도 '~' — 정오 기준 오브는 시각에 따라 변한다.
    expect(stable).toContain('  ~Moon [sextile] ~Mercury 4.8°')
    expect(stable).toContain('  ~Venus [opposition] Uranus 3.5°')
    // 달 각은 전부 '~' 가 붙는다.
    expect(stable).not.toMatch(/^ {2}(Moon|\S+ \[\w+\] Moon) /m)
    // 빠른 점은 앞뒤 어느 쪽이든 '~' 없이 나오지 않는다(느린 행성 Saturn/Uranus 는 그대로).
    expect(stable).not.toMatch(/^ {2}(Sun|Mercury|Venus) \[/m)
    expect(stable).not.toMatch(/^ {2}\S+ \[\w+\] (Sun|Mercury|Venus) /m)
    expect(stable).toContain(
      ' / ~ = varies over the birth day (time unknown; its orbs and exact dates use the noon value)'
    )
    // 진행 태양·달도 출생일 00:00~23:59 범위 — 정오 한 값의 정밀도를 싣지 않는다(doctrine-F4).
    expect(daily).toMatch(
      /^progression: P-Sun~ \w+ \d+°–(\w+ )?\d+° \/ P-Moon~ \w+ \d+°–(\w+ )?\d+°$/m
    )
    expect(daily).not.toMatch(/P-Moon \w+ \d+°/)
    expect(stable).toContain(
      '- astro symbols: R retrograde / (t) current transit / P-Sun, P-Moon = secondary progression / [domicile]/[exaltation]/[detriment]/[fall] = essential dignity'
    )
  })

  it('KO pair: 달~ 범위, ~달 각, 범례 ~', async () => {
    const { stable } = await buildDestinyContext(C, NOW, 'ko', undefined, ASTRO_ONLY)
    expect(stable).toContain(
      "  달~ 쌍둥이 19°32'–게 2°08' (출생일 범위, 정오 쌍둥이 25°52'; 하루의 ~83% 쌍둥이)"
    )
    expect(stable).toContain('본명 근접각 (0-2°):')
    expect(stable).toContain('본명 넓은각 (2-5°):')
    expect(stable).toContain('  ~달 [대립] 토성 0.4°')
    expect(stable).toContain(
      ' / ~ = 출생일 중 변동(시간 미상; 그 점의 오브·정확 날짜는 정오 값 기준)'
    )
    expect(stable).toContain('[본궁]/[고양]/[손상]/[추락] = 본질적 위계')
  })

  it('known birth time: single Moon position with dignity, no ~ anywhere', async () => {
    const { stable } = await buildDestinyContext(A, NOW, 'en', undefined, ASTRO_ONLY)
    expect(stable).toContain('  Moon Capricorn H4 [detriment]')
    expect(stable).not.toContain('Moon~')
    expect(stable).not.toContain('~Moon')
    expect(stable).not.toContain('~ = varies')
    expect(stable).toContain('natal tight (0-2°):')
  })
})
