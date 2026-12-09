/**
 * hiddenStemRelations — 시기 지지의 지장간 × 본명(일간·천간·일지 지장간) 접촉 표(판정 없음).
 * 캘린더 saju-jijanggan 추출기가 같은 함수를 부른다: 추출기 신호의 (모드·층·천간·본명 자리)가
 * 헬퍼 출력과 같은 순서로 일대일 대응해야 한다(90일 범위 + 대운·세운·월운 창 전부).
 */
import { describe, it, expect } from 'vitest'
import { hiddenStemRelations, type HiddenStemNatal } from '@/lib/saju/hiddenStemRelations'
import extractor from '@/lib/calendar-engine/extractors/saju-jijanggan'
import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import { JIJANGGAN } from '@/lib/saju/constants'
import { computeDayBranch } from '@/lib/calendar-engine/extractors/saju-shinsal'
import type { ActiveSignal } from '@/lib/calendar-engine/types'

// 1990-05-15 14:30 서울 — 庚午 辛巳 庚辰 癸未.
const A: HiddenStemNatal = {
  dayMaster: '庚',
  stems: [
    { pos: 'year', stem: '庚' },
    { pos: 'month', stem: '辛' },
    { pos: 'day', stem: '庚' },
    { pos: 'time', stem: '癸' },
  ],
  dayBranch: '辰',
}
const brief = (b: string, n: HiddenStemNatal) =>
  hiddenStemRelations(b, n).map((r) =>
    r.mode === 'tonggeun'
      ? `통근:${r.layer}:${r.stem}`
      : r.mode === 'amhap'
        ? `암합:${r.layer}:${r.stem}-${r.natalPos}${r.natalStem}:${r.transform}`
        : `충:${r.layer}:${r.stem}-${r.natalDayLayer}${r.natalDayStem}`
  )

describe('hiddenStemRelations — table facts', () => {
  it('丑 for 庚 day master: 癸(여기) clashes 辰 day-branch 丁? no — 辛(중기) roots and clashes 乙', () => {
    expect(brief('丑', A)).toEqual(['통근:중기:辛', '충:중기:辛-여기乙'])
  })

  it('寅: 戊(여기) combines hour 癸 (Fire), 丙(중기) combines month 辛 (Water), no root', () => {
    expect(brief('寅', A)).toEqual(['암합:여기:戊-time癸:화', '암합:중기:丙-month辛:수'])
  })

  it('卯: 乙(정기) combines both 庚 stems (year and day) in natal order', () => {
    expect(brief('卯', A)).toEqual(['암합:정기:乙-year庚:금', '암합:정기:乙-day庚:금'])
  })

  it('dropping the hour stem (time unknown) removes its combine only', () => {
    const noHour = { ...A, stems: A.stems.filter((s) => s.pos !== 'time') }
    expect(brief('寅', noHour)).toEqual(['암합:중기:丙-month辛:수'])
  })

  it('unknown branch or day master → []', () => {
    expect(hiddenStemRelations('X', A)).toEqual([])
    expect(hiddenStemRelations('子', { ...A, dayMaster: '?' })).toEqual([])
  })

  it('every branch is covered by the JIJANGGAN table', () => {
    for (const b of Object.keys(JIJANGGAN))
      expect(Array.isArray(hiddenStemRelations(b, A))).toBe(true)
  })
})

describe('hiddenStemRelations — parity with the saju-jijanggan extractor', () => {
  const sig = (s: ActiveSignal) => {
    const d = s.evidence.detail as Record<string, string>
    if (d.mode === 'tonggeun') return `통근:${d.jijangganLayer}:${d.jijangganStem}`
    if (d.mode === 'amhap')
      return `암합:${d.jijangganLayer}:${d.jijangganStem}-${d.natalStemPos}${d.natalStem}:${d.transform}`
    return `충:${d.jijangganLayer}:${d.jijangganStem}-${d.natalDayLayer}${d.natalDayStem}`
  }
  const cases = [
    { birthDate: '1990-05-15', birthTime: '14:30', gender: 'female', tu: false },
    { birthDate: '1988-08-08', birthTime: '12:00', gender: 'female', tu: true },
    { birthDate: '1990-12-31', birthTime: '23:59', gender: 'male', tu: false },
  ]
  for (const c of cases)
    it(`${c.birthDate}${c.tu ? ' (time unknown)' : ''}: 90 days of iljin + period windows`, async () => {
      const natal = await buildNatalContext({
        birthDate: c.birthDate,
        birthTime: c.birthTime,
        gender: c.gender as 'male' | 'female',
        latitude: 37.5665,
        longitude: 126.978,
        timeZone: 'Asia/Seoul',
        birthTimeUnknown: c.tu,
        now: new Date('2026-12-07T03:00:00Z'),
      })
      const P = natal.saju.pillars
      const helperNatal: HiddenStemNatal = {
        dayMaster: P.day.heavenlyStem.name,
        stems: (['year', 'month', 'day', 'time'] as const)
          .filter((k) => P[k]?.heavenlyStem?.name)
          .map((k) => ({ pos: k, stem: P[k]!.heavenlyStem.name })),
        dayBranch: P.day.earthlyBranch.name,
      }
      if (c.tu) expect(helperNatal.stems.some((s) => s.pos === 'time')).toBe(false)
      const out = extractor.extract({
        natal,
        range: {
          start: '2026-12-07T00:00:00.000Z',
          end: '2027-03-06T23:59:59.000Z',
          granularity: 'day',
        },
        cache: { get: () => undefined, set: () => undefined },
      } as never) as ActiveSignal[]
      // 신호 id 접두(…<layer>.<기간 키>.<지지>)별로 묶어 헬퍼와 비교.
      const byPrefix = new Map<string, ActiveSignal[]>()
      for (const s of out) {
        const prefix = s.id.replace(/\.(tonggeun|amhap|chung)\..*$/, '')
        byPrefix.set(prefix, [...(byPrefix.get(prefix) ?? []), s])
      }
      // 접촉 없는 날은 신호가 없다 — 90일 중 대부분 + 대운·세운·월운 창.
      expect(byPrefix.size).toBeGreaterThan(60)
      for (const [prefix, sigs] of byPrefix) {
        const branch = prefix.slice(-1)
        expect(sigs.map(sig)).toEqual(brief(branch, helperNatal))
      }
      // 반대 방향: 신호 없는 날도 헬퍼가 빈 배열이어야 한다 — 일진 90일의 총 개수 일치.
      let expectedDaily = 0
      for (let t = Date.UTC(2026, 11, 7); t <= Date.UTC(2027, 2, 6); t += 86_400_000)
        expectedDaily += brief(computeDayBranch(new Date(t)) ?? '', helperNatal).length
      expect(out.filter((s) => s.id.startsWith('saju.jijanggan.iljin.')).length).toBe(expectedDaily)
    }, 60000)
})
