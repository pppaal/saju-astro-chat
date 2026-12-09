/**
 * 운명상담사 컨텍스트 — whole-sign 프로펙션은 ASC 사인에서 세므로, 출생시각·출생지 미상
 * (placeUnreliable)이면 astroFacts 가 활성 하우스·연주를 null 로 비우고 상담사는 프로펙션
 * 줄을 내지 않는다(F5, OD-5). 예전엔 'H{n} 활성' 을 그대로 냈다.
 */
import { describe, it, expect } from 'vitest'
import { buildDestinyContext } from '@/lib/destiny/counselorContext'

const NOW = new Date(Date.UTC(2026, 10, 25, 12))
const BIRTH = {
  birthDate: '1990-05-15',
  birthTime: '14:30',
  gender: 'male' as const,
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
}
const ASTRO_ONLY = { saju: false, astro: true }

describe('buildDestinyContext — 프로펙션 줄', () => {
  it.each([
    ['출생시각 미상', { birthTime: '12:00', birthTimeUnknown: true }],
    ['출생지 미상', { birthCityUnknown: true }],
  ])('%s → 프로펙션 줄 없음 (ko·en)', async (_l, over) => {
    for (const locale of ['ko', 'en'] as const) {
      const { daily } = await buildDestinyContext(
        { ...BIRTH, ...over },
        NOW,
        locale,
        undefined,
        ASTRO_ONLY
      )
      expect(daily).not.toMatch(/프로펙션|Profection/)
    }
  })

  // 이 파일은 모킹된 천체력(tests/setup.ts)으로 돈다 — 사인·연주 값은 실제 천체력 테스트
  // (counselorTiming.real.node.test.ts)에서 잠그고, 여기선 줄 문법·나이·날짜만 본다.
  const PROF =
    /^Profection: age (\d+) H(\d+) \w+ \([^)]+\), lord \w+ \(\w+ H\d+\) from (\S+) · next age (\d+) H(\d+) \w+, lord \w+ \(\w+ H\d+\) from (\S+)$/m

  it('시각·출생지를 알면 프로펙션 줄이 있다(대조군) — 프로펙션 사인·연주 자리 + 다음 해(D2)', async () => {
    const { daily } = await buildDestinyContext(BIRTH, NOW, 'en', undefined, ASTRO_ONLY)
    const m = PROF.exec(daily)
    expect(m, daily).not.toBeNull()
    expect(m!.slice(1)).toEqual(['36', '1', '2026-05-15', '37', '2', '2027-05-15'])
    const ko = await buildDestinyContext(BIRTH, NOW, 'ko', undefined, ASTRO_ONLY)
    expect(ko.daily).toMatch(
      /^프로펙션: 만 36세 H1 \S+ \([^)]+\), 연주 \S+ \(\S+ H\d+\) 2026-05-15부터 · 다음 만 37세 H2 \S+, 연주 \S+ \(\S+ H\d+\) 2027-05-15부터$/m
    )
  })

  it('D (1990-12-31 23:59 Seoul): the profection year turns on the civil birthday 2026-12-31, not 2027-01-01', async () => {
    const D = { ...BIRTH, birthDate: '1990-12-31', birthTime: '23:59' }
    const at = (m: number, d: number) => new Date(Date.UTC(2026, m - 1, d, 12))
    const row = async (m: number, d: number) =>
      PROF.exec((await buildDestinyContext(D, at(m, d), 'en', undefined, ASTRO_ONLY)).daily)!.slice(
        1
      )
    expect(await row(12, 7)).toEqual(['35', '12', '2025-12-31', '36', '1', '2026-12-31'])
    expect(await row(12, 30)).toEqual(['35', '12', '2025-12-31', '36', '1', '2026-12-31'])
    expect(await row(12, 31)).toEqual(['36', '1', '2026-12-31', '37', '2', '2027-12-31'])
  }, 60_000)
})
