/**
 * 상담사 점성 타이밍 — 실제 천체력으로 본 날짜 달린 사실 (B1 · B2 · B3 · A13 · A08 · A21).
 *
 * 판정 없이 엔진 값만: 트랜짓 줄(접근/분리, 3° 창 안의 정확·정지 순간의 출생 tz 날짜, 3° 이탈일,
 * 달은 한 줄),
 * 향후 12개월 일·월식(출생 tz 날짜), 지금 적용 중인 솔라 리턴과 다음 회귀일, ZR 정신점 L1·L2,
 * 24개월 안 생애주기 통과, 본명 추가점 줄. 날짜는 한 타임라인 — 보는 사람의 해 안이면 MM-DD.
 *
 *  A  1990-05-15 14:30 서울 여 — 보는 날 2026-12-07
 *  B3 1995-03-10 09:15 LA 남, 출생 도시 미상 — 2026-12-06 (앵글·하우스·ZR 가림, SR 날짜만)
 *  C  1988-08-08 서울 여, 출생시각 미상 — 2026-12-07 (달 줄·SR·ZR 없음, 빠른 본명 점 '~')
 *  D  1990-12-31 23:59 서울 남 — 2026-12-07 (생일 전 → 2025 회귀가 적용 중)
 *
 * 전역 setup 이 swisseph 를 모킹하므로 이 파일은 unmock 하고 node 에서 돈다. native swisseph
 * 가 없으면 로컬에선 skip, CI·destiny release 게이트에선 실패(tests/helpers/realEphemeris.ts).
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildDestinyContext } = await import('@/lib/destiny/counselorContext')

type Birth = Parameters<typeof buildDestinyContext>[0]

const A: Birth = {
  birthDate: '1990-05-15',
  birthTime: '14:30',
  gender: 'female',
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
}
const B3: Birth = {
  birthDate: '1995-03-10',
  birthTime: '09:15',
  gender: 'male',
  timezone: 'America/Los_Angeles',
  latitude: 34.0522,
  longitude: -118.2437,
  birthCityUnknown: true,
}
const C: Birth = {
  birthDate: '1988-08-08',
  birthTime: '12:00',
  gender: 'female',
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
  birthTimeUnknown: true,
}
const D: Birth = {
  birthDate: '1990-12-31',
  birthTime: '23:59',
  gender: 'male',
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
}

/** ensureCounselorContext 가 넘기는 '오늘' 그릇 — 보는 사람 tz 날짜 D 의 UTC 정오. */
function carrier(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

async function ctx(birth: Birth, date: string, locale: 'ko' | 'en' = 'en') {
  const c = await buildDestinyContext(birth, carrier(date), locale, undefined, {
    saju: false,
    astro: true,
  })
  expect(c.degraded).toBeFalsy()
  return { stable: c.stable, daily: c.daily }
}

/** 머리말 아래 두 칸 들여쓴 줄들. */
function block(text: string, header: string): string[] {
  const lines = text.split('\n')
  const i = lines.findIndex((l) => l.startsWith(header))
  if (i < 0) return []
  const out: string[] = []
  for (let k = i + 1; k < lines.length && /^ {2}\S/.test(lines[k]); k++) out.push(lines[k])
  return out
}

const VERDICT_EN =
  /\b(good|bad|favou?rable|unfavou?rable|strong|weak|lucky|unlucky|benefic|malefic|positive|negative|score|grade)\b/i
const VERDICT_KO = /좋|나쁜|나쁨|강한|약한|유리|불리|길하|흉하|점수|등급/

describeRealEphemeris('counselor astro timing — dated raw facts on one timeline', () => {
  it('A (EN): transit rows carry status, exact/station dates and the 3° exit; one Moon row', async () => {
    const { stable, daily } = await ctx(A, '2026-12-07')
    const rows = block(daily, 'transits (orb≤3°):')
    expect(rows.length).toBe(10)
    expect(rows.filter((r) => r.startsWith('  Moon(t)'))).toEqual([
      '  Moon(t) [sextile] Moon 0.0° (today)',
    ])
    expect(rows).toContain(
      '  Node(t) [trine] MC 0.4° applying · exact 12-09 · in orb to 2027-03-24'
    )
    // 3° 이탈일 — 캘린더 run(행성별 넓은 오브)의 끝이 아니다: 북교점 □ 태양은 01-04 정오 2.93°,
    // 01-06 정오 3.17° — 01-05 에 3° 를 벗어난다(예전 'in orb to 2027-04-05' 는 5° 가까운 창).
    expect(rows).toContain('  Node(t) [square] Sun 0.9° separating · in orb to 2027-01-05')
    expect(rows).toContain('  Node(t) [square] Fortune 0.1° separating · in orb to 2027-03-11')
    // 역행 중 분리 → 12-11 정지(2026-12-11T00:00Z = 서울 09:00) → 다시 접근해 정확 → 3° 이탈
    expect(rows).toContain(
      '  Saturn(t) [square] Uranus 1.2° separating · station 12-11 → applying · exact 2027-01-17 · in orb to 2027-02-21'
    )
    expect(rows).toContain(
      '  Jupiter(t) [square] Sun 2.8° separating · station 12-13 → applying · exact 2027-01-26 · in orb to 2027-02-18'
    )
    // 교점 흔들림 — 이어지는 정확 통과는 한 항목
    expect(rows).toContain(
      '  Node(t) [square] Lilith 1.8° applying · exact 12-26, 12-29, 2027-01-01 · in orb to 2027-04-10'
    )
    // 12-08 정오 3.51° — 오늘(12-07) 안에 3° 를 벗어난다
    expect(rows).toContain('  Sun(t) [trine] Venus 2.5° separating · in orb to 12-07')
    // B1 — 본명 추가점 줄(시각·장소를 앎)
    expect(stable).toContain(
      '  points: Chiron Cancer H10 · Lilith Scorpio H3 · Fortune Taurus H9 · Vertex Pisces H6 · South Node Leo'
    )
  }, 60_000)

  it('A (EN): eclipses over the next 12 months, SR in force, ZR Spirit, no life-cycle line', async () => {
    const { daily } = await ctx(A, '2026-12-07')
    const ecl = block(daily, 'eclipses (next 12 months, natal contacts ≤3°):')
    // 12월 기준 — 다음 해 사건이 모두 실린다. 2027-02-06 UTC 금환일식은 서울 날짜 02-07.
    expect(ecl.map((l) => l.trim().split(' ')[0])).toEqual([
      '2027-02-07',
      '2027-02-21',
      '2027-07-19',
      '2027-08-02',
      '2027-08-17',
    ])
    expect(ecl[0]).toBe(
      '  2027-02-07 annular solar Aquarius 17°: Pluto [square] 1.45° (eclipse@H5)'
    )
    expect(ecl[1]).toBe('  2027-02-21 penumbral lunar Virgo 1°: none (eclipse@H12)')
    expect(daily).toContain(
      'solar return in force since 05-15, next 2027-05-15 (H#=SR-chart house): ASC Gemini, Sun H12, stellium H12 (Sun·Mercury·Venus·Uranus), Saturn H11'
    )
    expect(daily).toContain(
      'ZR Spirit: L1 Aquarius 2017-05-15~2047-05-15 · L2 Leo 07-15~2028-02-13 (peak)'
    )
    expect(daily).not.toMatch(/life cycle:/)
  }, 60_000)

  it('A (KO): same facts in Korean labels', async () => {
    const { stable, daily } = await ctx(A, '2026-12-07', 'ko')
    expect(daily).toContain(
      '  토성(현재) [긴장] 천왕성 1.2° 분리 · 정지 12-11 → 접근 · 정확 2027-01-17 · 2027-02-21까지 오브 내'
    )
    expect(daily).toContain('  달(현재) [협력] 달 0.0° (오늘)')
    expect(daily).toContain('  2027-02-07 금환일식 물병 17°: 명왕성 [긴장] 1.45° (식점 H5)')
    expect(daily).toMatch(/^태양회귀 05-15부터 적용 중, 다음 2027-05-15 \(H#=회귀차트 하우스\): /m)
    expect(daily).toContain(
      'ZR 영혼: L1 물병 2017-05-15~2047-05-15 · L2 사자 07-15~2028-02-13 (정점)'
    )
    expect(stable).toMatch(/^ {2}포인트: 카이런 게 H10 · 릴리스 전갈 H3 · 포르투나 황소 H9 · /m)
  }, 60_000)

  it('A: the timing block carries no verdict words (EN/KO)', async () => {
    for (const locale of ['en', 'ko'] as const) {
      const { daily } = await ctx(A, '2026-12-07', locale)
      const timing = daily.split('\n').filter((l) => !l.startsWith('#'))
      expect(timing.join('\n')).not.toMatch(locale === 'en' ? VERDICT_EN : VERDICT_KO)
    }
  }, 60_000)

  it('A at 2024-12-07: eclipse window end, birth-tz dates, every upcoming pass, life cycle', async () => {
    const { daily } = await ctx(A, '2024-12-07')
    const ecl = block(daily, 'eclipses (next 12 months, natal contacts ≤3°):')
    // 2025-09-07 18:11Z 월식 · 09-21 19:41Z 일식 = 서울 09-08 · 09-22. 2026-02-17 은 창 밖.
    expect(ecl.map((l) => l.trim().split(' ')[0])).toEqual([
      '2025-03-14',
      '2025-03-29',
      '2025-09-08',
      '2025-09-22',
    ])
    // 10-01 에 이미 정확했던 run — 오늘 뒤의 정확(12-30)을 싣는다
    expect(daily).toContain(
      '  Saturn(t) [sextile] Neptune 1.3° applying · exact 12-30 · in orb to 2025-01-31'
    )
    // 역행 중 정확(12-15) → 정지 → 순행으로 다시 정확(2025-03-17) — 두 통과 다(doctrine-F2)
    expect(daily).toContain(
      '  Uranus(t) [conjunction] Sun 0.3° applying · exact 12-15 · station 2025-01-31 → applying · exact 2025-03-17 · in orb to 2025-05-15'
    )
    expect(daily).toContain(
      'life cycle: 3rd Jupiter return 2025-07-22 (in orb 2025-07-17~2025-07-26)'
    )
  }, 60_000)

  it('B3 (city unknown): no angle/Fortune/Vertex rows, SR dates only, no ZR, points masked', async () => {
    const { stable, daily } = await ctx(B3, '2026-12-06')
    const rows = block(daily, 'transits (orb≤3°):')
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.filter((r) => /\b(ASC|MC|Fortune|Vertex)\b/.test(r))).toEqual([])
    // 토성 정지 2026-12-11T00:00Z = LA 12-10 16:00 — 정오 표본(12-11)이 아니라 그 순간의 LA 날짜.
    // 정확각에 못 미치고(0.5°) 돌아선다.
    expect(rows).toContain(
      '  Saturn(t) [sextile] Lilith 0.5° applying · station 12-10 (0.5°) → separating · in orb to 2027-02-02'
    )
    expect(rows).toContain(
      '  Saturn(t) [sextile] Venus 1.2° separating · station 12-10 → applying · exact 2027-01-17 · in orb to 2027-02-20'
    )
    // 일·월식 날짜는 출생 tz(LA) — 2027-02-06 금환일식, 식점 하우스 없음
    const ecl = block(daily, 'eclipses (next 12 months, natal contacts ≤3°):')
    expect(ecl[0]).toBe('  2027-02-06 annular solar Aquarius 17°: none')
    expect(ecl.join('\n')).not.toMatch(/eclipse@H/)
    expect(daily.split('\n')).toContain('solar return in force since 03-09, next 2027-03-10')
    expect(daily).not.toMatch(/ZR Spirit/)
    expect(stable).toContain('  points: Chiron Virgo · Lilith Gemini · South Node Taurus')
  }, 60_000)

  it('C (time unknown): no Moon rows, no SR, no ZR; life cycle inside 24 months', async () => {
    const { stable, daily } = await ctx(C, '2026-12-07')
    const rows = block(daily, 'transits (orb≤3°):')
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.filter((r) => /\bMoon\b/.test(r))).toEqual([])
    // 정확각에 못 미치고 12-11 정지 — 그 순간 오브가 이 통과의 최소
    expect(rows).toContain(
      '  Saturn(t) [square] Neptune 0.1° applying · station 12-11 (0.1°) → separating · in orb to 2027-02-08'
    )
    // 다중 통과 — 12-21 정확(역행) → 2027-02-08 정지(13:00Z = 서울 22:00) → 03-28 다시 정확.
    // 예전엔 run 전체 최소(03-28)만 실어 2주 뒤의 정확 통과가 빠졌다(doctrine-F2).
    expect(rows).toContain(
      '  Uranus(t) [conjunction] Jupiter 0.6° applying · exact 12-21 · station 2027-02-08 → applying · exact 2027-03-28 · in orb to 2027-05-25'
    )
    // 하루 ≥0.5° 움직이는 본명 점(태양·금성)은 '~' — orb·날짜가 정오 앵커 근사(doctrine-F8)
    expect(rows).toContain('  Sun(t) [trine] ~Sun 0.7° applying · exact 12-08 · in orb to 12-11')
    expect(rows.filter((r) => /\[(?:trine|square)\] Venus/.test(r))).toEqual([])
    expect(daily).toContain('  2027-02-07 annular solar Aquarius 17°: ~Sun [opposition] 1.88°')
    // 진행 태양·달도 출생일 00:00~23:59 범위(doctrine-F4) — 정오 앵커 한 값의 도수를 싣지 않는다
    expect(daily).toContain('progression: P-Sun~ Virgo 22°–23° / P-Moon~ Scorpio 2°–15°')
    expect(daily).not.toMatch(/P-Moon Scorpio 9°/)
    expect(daily).not.toMatch(/solar return/)
    expect(daily).not.toMatch(/ZR Spirit/)
    expect(daily).toContain(
      'life cycle: Neptune square natal Neptune 2028-05-09, last pass 2029-03-10 (in orb 2028-04-10~2029-04-06)'
    )
    expect(stable).toContain('  points: Chiron Cancer · Lilith Virgo · South Node Virgo')
  }, 60_000)

  it('D (birthday 12-31, viewed 12-07): the 2025 return is in force, next is 12-31', async () => {
    const { daily } = await ctx(D, '2026-12-07')
    expect(daily).toContain(
      'solar return in force since 2025-12-31, next 12-31 (H#=SR-chart house): ASC Aries, Sun H10, stellium H10 (Sun·Venus·Mars), Saturn H12'
    )
    // ZR 경계는 순간 → 출생 tz 날짜, 끝은 다음 기간 첫날의 전날(사주 창과 같은 '~')
    expect(daily).toContain(
      'ZR Spirit: L1 Gemini 2025-12-31~2045-12-30 (peak) · L2 Gemini 2025-12-31~2027-08-31 (peak)'
    )
    // 정확 통과가 오늘 뒤에 있으면 싣는다(Pluto ⚹ Vertex — 12-10)
    expect(daily).toContain(
      '  Pluto(t) [sextile] Vertex 0.1° applying · exact 12-10 · in orb to 2027-03-26'
    )
  }, 60_000)

  it('time unknown (Delhi): eclipse contacts to the natal Moon are dropped, fast points get ~', async () => {
    // correctness-F1 — 정오 앵커 달(염소 24°)과 2027-07-18 월식(염소 25°)의 orb 는 출생 시각에 따라
    // 0–7° 어디든 된다. 트랜짓 줄처럼 본명 달 접촉은 싣지 않는다.
    const delhi: Birth = {
      birthDate: '1990-05-15',
      birthTime: '12:00',
      gender: 'female',
      timezone: 'Asia/Kolkata',
      latitude: 28.61,
      longitude: 77.21,
      birthTimeUnknown: true,
    }
    const { daily } = await ctx(delhi, '2026-12-07')
    const ecl = block(daily, 'eclipses (next 12 months, natal contacts ≤3°):')
    expect(ecl).toContain('  2027-07-18 penumbral lunar Capricorn 25°: Saturn [conjunction] 0.71°')
    expect(ecl.join('\n')).not.toMatch(/Moon/)
    expect(ecl).toContain(
      '  2027-08-17 penumbral lunar Aquarius 24°: ~Sun [square] 0.10°, Lilith [square] 2.62°'
    )
    expect(block(daily, 'transits (orb≤3°):').join('\n')).not.toMatch(/Moon/)
  }, 60_000)

  it('is deterministic for the same viewer date', async () => {
    const one = await ctx(A, '2026-12-07')
    const two = await ctx(A, '2026-12-07')
    expect(two.daily).toBe(one.daily)
  }, 60_000)
})
