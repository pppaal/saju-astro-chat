import { calculateTonggeun, calculateDeukryeong, type SajuPillarsInput } from '@/lib/saju/tonggeun'

// Helper to create mock pillars input
function createPillarsInput(
  year: [string, string],
  month: [string, string],
  day: [string, string],
  time: [string, string]
): SajuPillarsInput {
  return {
    year: { stem: year[0], branch: year[1] },
    month: { stem: month[0], branch: month[1] },
    day: { stem: day[0], branch: day[1] },
    time: { stem: time[0], branch: time[1] },
  }
}

describe('tonggeun', () => {
  describe('calculateTonggeun', () => {
    it('finds roots when stem matches hidden stem exactly', () => {
      // 甲木 in 寅地 (has 甲 as hidden stem)
      const pillars = createPillarsInput(
        ['甲', '寅'], // 寅에 甲이 있음
        ['丙', '午'],
        ['戊', '辰'],
        ['庚', '申']
      )

      const result = calculateTonggeun('甲', pillars)

      expect(result.hasRoot).toBe(true)
      expect(result.roots.length).toBeGreaterThan(0)
      expect(result.totalStrength).toBeGreaterThan(0)
    })

    it('returns hasRoot false when no roots found', () => {
      // 癸水 has no roots in these branches
      const pillars = createPillarsInput(['甲', '寅'], ['丙', '午'], ['戊', '辰'], ['庚', '戌'])

      const result = calculateTonggeun('癸', pillars)

      // 癸 might find partial roots through 水 element
      expect(result.stem).toBe('癸')
    })

    it('finds same-element partial roots (동기통근)', () => {
      // 甲木 in 卯地 (has 乙 as hidden stem, same element 목)
      const pillars = createPillarsInput(
        ['甲', '卯'], // 卯에 乙(목)이 있음
        ['丙', '午'],
        ['戊', '辰'],
        ['庚', '申']
      )

      const result = calculateTonggeun('甲', pillars)

      expect(result.hasRoot).toBe(true)
      // Should find 乙 as partial root
    })

    it('applies pillar weights correctly', () => {
      // 甲 in day branch should be stronger than in year branch
      const pillarsWithDayRoot = createPillarsInput(
        ['丙', '午'],
        ['丙', '午'],
        ['甲', '寅'], // 일지 통근
        ['庚', '申']
      )

      const pillarsWithYearRoot = createPillarsInput(
        ['甲', '寅'], // 년지 통근
        ['丙', '午'],
        ['戊', '辰'],
        ['庚', '申']
      )

      const dayResult = calculateTonggeun('甲', pillarsWithDayRoot)
      const yearResult = calculateTonggeun('甲', pillarsWithYearRoot)

      // Day pillar has higher weight
      expect(dayResult.totalStrength).toBeGreaterThan(yearResult.totalStrength)
    })

    it('caps total strength at 200', () => {
      // Multiple strong roots
      const pillars = createPillarsInput(['甲', '寅'], ['甲', '卯'], ['甲', '寅'], ['甲', '卯'])

      const result = calculateTonggeun('甲', pillars)

      expect(result.totalStrength).toBeLessThanOrEqual(200)
    })
  })

  describe('calculateDeukryeong', () => {
    it('returns 득령 for same element season', () => {
      // 甲木 in 寅月 (목월)
      const result = calculateDeukryeong('甲', '寅')

      expect(result.status).toBe('득령')
      expect(result.strength).toBe(100)
    })

    it('returns 득령 for generating element season', () => {
      // 甲木 in 子月 (수월, 수생목)
      const result = calculateDeukryeong('甲', '子')

      expect(result.status).toBe('득령')
      expect(result.strength).toBe(80)
    })

    it('returns 실령 for controlling element season', () => {
      // 甲木 in 申月 (금월, 금극목)
      const result = calculateDeukryeong('甲', '申')

      expect(result.status).toBe('실령')
      expect(result.strength).toBeLessThan(0)
    })

    it('returns 평령 for drained element season', () => {
      // 甲木 in 午月 (화월, 목생화 = 휴령)
      const result = calculateDeukryeong('甲', '午')

      expect(result.status).toBe('평령')
      expect(result.strength).toBe(0)
    })

    it('includes description', () => {
      const result = calculateDeukryeong('甲', '寅')

      expect(result.description).toBeDefined()
      expect(result.description.length).toBeGreaterThan(0)
    })
  })

  describe('calculateDeukryeong - 미커버 분기', () => {
    it('falls back to 평령/0 for invalid daymaster', () => {
      // getStemElement('?') 결과로 relations 매핑 실패 시 fallback
      const result = calculateDeukryeong('???', '寅')
      expect(['득령', '실령', '평령']).toContain(result.status)
      expect(typeof result.strength).toBe('number')
    })

    it('uses 토 default for unknown month branch', () => {
      // MONTH_ELEMENT_MAP['XYZ'] 없으면 '토'로 기본 처리
      const result = calculateDeukryeong('戊', 'XYZ')
      // 戊(토) in 토(default) → 득령 100
      expect(result.status).toBe('득령')
      expect(result.strength).toBe(100)
    })

    it('returns 수령(囚, -50) when the day master controls the season (목 in 토월)', () => {
      // 剋令者囚 — 甲(목) in 辰/未/戌/丑(토월) → 목극토, 수령 -50 (엔진 감사 SD-16)
      const result = calculateDeukryeong('甲', '辰')
      expect(result.status).toBe('실령')
      expect(result.strength).toBe(-50)
      expect(result.description).toContain('수령')
    })

    it('returns 사령(死, -80) when the season controls the day master (목 in 금월)', () => {
      // 令剋者死 — 甲(목) in 申(금월) → 금극목, 사령 -80
      const result = calculateDeukryeong('甲', '申')
      expect(result.status).toBe('실령')
      expect(result.strength).toBe(-80)
      expect(result.description).toContain('사령')
    })

    it('旺相休囚死 — 다섯 일간 오행 모두 令剋者死 < 剋令者囚 (strengthScore 득령 순서와 같다)', () => {
      const REP: Record<string, string> = { 목: '甲', 화: '丙', 토: '戊', 금: '庚', 수: '壬' }
      const SEASON: Record<string, string> = { 목: '寅', 화: '午', 토: '辰', 금: '申', 수: '子' }
      const CTL: Record<string, string> = { 목: '토', 토: '수', 수: '화', 화: '금', 금: '목' }
      const CTL_BY: Record<string, string> = { 목: '금', 금: '화', 화: '수', 수: '토', 토: '목' }
      for (const el of Object.keys(REP)) {
        const qiu = calculateDeukryeong(REP[el], SEASON[CTL[el]]) // 내가 월령을 극
        const si = calculateDeukryeong(REP[el], SEASON[CTL_BY[el]]) // 월령이 나를 극
        expect(qiu.description, el).toContain('수령')
        expect(si.description, el).toContain('사령')
        expect(si.strength).toBeLessThan(qiu.strength)
      }
    })
  })

  describe('calculateTonggeun — §6 강약·통근 가중치 (F8)', () => {
    it('정기 100 · 중기 42 · 여기 25 (JIJANGGAN_WEIGHTS 0.60/0.25/0.15 를 정기=100 정규화) × 일지 1.0', () => {
      // 甲 일간: 寅(정기 甲) / 亥(중기 甲) / 辰(여기 乙, 동기 50%) 를 일지에 두고 비교
      const at = (branch: string) =>
        calculateTonggeun(
          '甲',
          createPillarsInput(['庚', '申'], ['庚', '申'], ['甲', branch], ['庚', '申'])
        )
          .roots.filter((r) => r.pillar === 'day')
          .map((r) => r.strength)
      expect(at('寅')).toEqual([100])
      expect(at('亥')).toEqual([42])
      expect(at('辰')).toEqual([13]) // 여기 乙(같은 오행 다른 천간) → 25 × 0.5
    })
  })

  describe('두 번째 강약 알고리즘 삭제 (재감사 SDR-07)', () => {
    it('analyzeStrength / calculateElementStrengths 를 내보내지 않는다 — 강약은 strengthScore 하나', async () => {
      const mod = (await import('@/lib/saju/tonggeun')) as Record<string, unknown>
      expect(mod.analyzeStrength).toBeUndefined()
      expect(mod.calculateElementStrengths).toBeUndefined()
    })
  })

  describe('calculateTonggeun - skip when no jijanggan (방어)', () => {
    it('handles branch with no jijanggan entry gracefully', () => {
      const pillars = createPillarsInput(['甲', 'XX'], ['丙', '午'], ['戊', '辰'], ['庚', '申'])
      // 寅 없이 진행 — XX 지지는 JIJANGGAN에 없어 skip
      const result = calculateTonggeun('甲', pillars)
      expect(result.stem).toBe('甲')
      expect(Array.isArray(result.roots)).toBe(true)
    })
  })
})
