/**
 * 운명상담사 데이터 소스 토글(사주만/점성만/둘 다) — LLM 에 들어가는 컨텍스트가 선택한 소스만
 * 담는지 검증한다(시스템 프롬프트 쪽은 tests/lib/prompts/counselorRules.test.ts).
 *
 * 실제 모델 호출은 비결정적이라 CI 에 못 박는다. 대신 모델 *입력*에서 선택 안 한 시스템이 통째로
 * 빠지는지를 결정론적으로 검증한다 — 입력에 점성 데이터가 없으면 모델이 점성을 근거로 답할 수 없다.
 */
import { describe, it, expect } from 'vitest'
import { buildWholeContext as buildDestinyContext } from '../../helpers/wholeContext'

const NOW = new Date('2026-06-22T12:00:00')
const BIRTH = {
  birthDate: '1990-05-15',
  birthTime: '14:30',
  gender: 'male' as const,
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
  birthTimeUnknown: false,
  birthCityUnknown: false,
}

// 각 시스템 고유 마커 — 한쪽 소스로 빌드한 컨텍스트에 반대 시스템 마커가 하나도
// 없어야 한다. 헤더(## 사주/## 점성)는 섹션 자체, 나머지는 그 시스템 고유 개념.
const SAJU_MARKERS = ['## 사주', '## 일진', '대운', '일간']
const ASTRO_MARKERS = ['## 점성', '프로펙션', '트랜짓', '솔라리턴']

describe('counselor source toggle — 컨텍스트 데이터 격리', () => {
  it('사주만: 사주 데이터 포함, 점성 데이터 0 (헤더·프로펙션·트랜짓·솔라리턴 누수 없음)', async () => {
    const { stable, daily } = await buildDestinyContext(BIRTH, NOW, 'ko', undefined, {
      saju: true,
      astro: false,
    })
    const all = `${stable}\n${daily}`
    expect(stable).toContain('## 사주')
    for (const m of ASTRO_MARKERS) expect(all).not.toContain(m)
  })

  it('점성만: 점성 데이터 포함, 사주 데이터 0 (사주·일진·대운·일간 누수 없음)', async () => {
    const { stable, daily } = await buildDestinyContext(BIRTH, NOW, 'ko', undefined, {
      saju: false,
      astro: true,
    })
    const all = `${stable}\n${daily}`
    expect(stable).toContain('## 점성')
    for (const m of SAJU_MARKERS) expect(all).not.toContain(m)
  })

  it('둘 다: 사주·점성 데이터 모두 포함 (기존 동작)', async () => {
    const { stable, daily } = await buildDestinyContext(BIRTH, NOW, 'ko', undefined, {
      saju: true,
      astro: true,
    })
    const all = `${stable}\n${daily}`
    expect(stable).toContain('## 사주')
    expect(stable).toContain('## 점성')
    expect(all).toContain('## 일진') // 사주 일진
    expect(all).toContain('프로펙션') // 점성
  })

  it('점성만 + 출생시간 미상: 크래시 없이 점성 데이터, 사주 누수 0', async () => {
    const { stable, daily } = await buildDestinyContext(
      { ...BIRTH, birthTime: '00:00', birthTimeUnknown: true },
      NOW,
      'ko',
      undefined,
      { saju: false, astro: true }
    )
    const all = `${stable}\n${daily}`
    expect(stable).toContain('## 점성')
    for (const m of SAJU_MARKERS) expect(all).not.toContain(m)
  })

  it('EN 로케일도 동일하게 격리된다 (사주만 → 점성 섹션 없음)', async () => {
    const { stable, daily } = await buildDestinyContext(BIRTH, NOW, 'en', undefined, {
      saju: true,
      astro: false,
    })
    const all = `${stable}\n${daily}`
    expect(stable).toContain('## SAJU')
    expect(all).not.toContain('## ASTRO')
    expect(all).not.toContain('profection')
  })
})

// 점성만이 '둘 다'보다 점성 사실을 덜 받는지 — 받지 않는다. 출생 점성 블록(## ASTRO ~ ## LEGEND)은
// 바이트 동일, '둘 다'의 점성 타이밍 묶음(트랜짓 ~ 프로펙션·ZR, ## MONTHS AHEAD 앞까지)은 점성만
// 일별 컨텍스트에 그대로 들어 있다. 빠지는 건 사주 블록뿐이다.
describe('counselor source toggle — astro-only gets every astrology fact that both mode sends', () => {
  const between = (text: string, start: string, end: string | null) => {
    const i = text.indexOf(start)
    expect(i).toBeGreaterThanOrEqual(0)
    const j = end ? text.indexOf(end, i) : -1
    return (j > i ? text.slice(i, j) : text.slice(i)).trim()
  }

  it.each([
    ['birth time known', BIRTH],
    ['birth time unknown', { ...BIRTH, birthTime: '00:00', birthTimeUnknown: true }],
  ])('EN, %s: natal astro block identical, astro timing fully carried', async (_label, birth) => {
    const both = await buildDestinyContext(birth, NOW, 'en', undefined, { saju: true, astro: true })
    const astro = await buildDestinyContext(birth, NOW, 'en', undefined, {
      saju: false,
      astro: true,
    })
    // 본명 점성 블록은 다음 '## ' 머리(둘 다 = ## LIFE MAP, 점성만 = ## LIFE MILESTONES)까지.
    const natalBoth = between(both.stable, '## ASTRO', '\n## ')
    expect(natalBoth.length).toBeGreaterThan(200)
    expect(between(astro.stable, '## ASTRO', '\n## ')).toBe(natalBoth)

    const timingBoth = between(both.daily, 'transits (orb', '## MONTHS AHEAD')
    expect(timingBoth).toMatch(/eclipses/)
    // '둘 다'에서 질문이 부를 때만 가는 줄까지 되돌려 놓고 견준다 — 줄의 차례만 다르다.
    const lines = new Set(astro.daily.split('\n'))
    for (const line of timingBoth.split('\n')) expect(lines, line).toContain(line)
  })
})
