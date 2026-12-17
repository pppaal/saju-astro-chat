/**
 * 무거운 구간(heavy runs) — 3차 블라인드(chat10 r3): 접촉 하나가 오브를 벗어나는 날을 그 행성의 무게가
 * 걷히는 날로 읽었다('토성은 2월 말 풀린다' — 그날 토성은 금성에 정확, 이어 카이런·해왕성·달). 엔진이
 * 토성~명왕성의 합·긴장·대립 3° 창을 천체별로 잇고(3주 안의 틈은 한 구간), 그 끝을 적는다.
 */
import { describe, it, expect } from 'vitest'
import { formatHeavyRunLines, heavyRunsOf, HEAVY_GAP_DAYS } from '@/lib/destiny/counselorTiming'
import type { HardWindow } from '@/lib/destiny/skyScan'

const ms = (ymd: string) => Date.parse(`${ymd}T03:00:00Z`)
const win = (
  body: string,
  target: string,
  enter: string,
  leave: string,
  extra: Partial<HardWindow> = {}
): HardWindow => ({
  body,
  aspect: 'square',
  target,
  varies: false,
  enterMs: ms(enter),
  leaveMs: ms(leave),
  startsIn: false,
  open: false,
  ...extra,
})

describe('heavyRunsOf', () => {
  it('joins one body’s windows across gaps under three weeks and keeps the targets in order', () => {
    const runs = heavyRunsOf(
      [
        win('Saturn', 'Venus', '2027-01-20', '2027-03-20'),
        win('Saturn', 'Jupiter', '2026-12-17', '2027-02-24', { startsIn: true }),
        win('Saturn', 'Chiron', '2027-02-10', '2027-04-05'),
        // 28 days after 04-05: a new run
        win('Saturn', 'Moon', '2027-05-03', '2027-12-17', { open: true }),
      ],
      'en'
    )
    expect(runs).toHaveLength(2)
    expect(runs[0]).toMatchObject({
      body: 'Saturn',
      startMs: ms('2026-12-17'),
      endMs: ms('2027-04-05'),
      startsIn: true,
      open: false,
      targets: ['Jupiter', 'Venus', 'Chiron'],
    })
    expect(runs[1]).toMatchObject({ startMs: ms('2027-05-03'), open: true, targets: ['Moon'] })
  })

  it('a gap of exactly three weeks still joins; one day more splits', () => {
    const day = 86_400_000
    const a = win('Pluto', 'ASC', '2027-01-01', '2027-02-01')
    const joined = {
      ...win('Pluto', 'Moon', '2027-03-01', '2027-04-01'),
      enterMs: a.leaveMs + HEAVY_GAP_DAYS * day,
    }
    expect(heavyRunsOf([a, joined], 'en')).toHaveLength(1)
    expect(heavyRunsOf([a, { ...joined, enterMs: joined.enterMs + day }], 'en')).toHaveLength(2)
  })

  it('a window inside a longer one never shortens the run; bodies stay apart, in Saturn→Pluto order', () => {
    const runs = heavyRunsOf(
      [
        win('Pluto', 'ASC', '2026-12-17', '2027-12-17', { startsIn: true, open: true }),
        win('Pluto', 'Mercury', '2027-03-01', '2027-04-01'),
        win('Neptune', 'Mercury', '2026-12-17', '2027-02-15', { startsIn: true, varies: true }),
      ],
      'en'
    )
    expect(runs.map((r) => r.body)).toEqual(['Neptune', 'Pluto'])
    expect(runs[1]).toMatchObject({ open: true, endMs: ms('2027-12-17') })
  })

  it('marks a birth-day-varying target with ~', () => {
    const [r] = heavyRunsOf(
      [win('Saturn', 'Venus', '2027-01-01', '2027-02-01', { varies: true })],
      'en'
    )
    expect(r.targets).toEqual(['~Venus'])
  })
})

describe('formatHeavyRunLines', () => {
  const runs = heavyRunsOf(
    [
      win('Saturn', 'Jupiter', '2026-12-17', '2027-04-05', { startsIn: true }),
      win('Saturn', 'Moon', '2027-05-03', '2027-12-17', { open: true }),
      win('Pluto', 'ASC', '2026-12-17', '2027-12-17', { startsIn: true, open: true }),
    ],
    'en'
  )

  it('EN: one line per body, now / past the last scanned day at the open ends', () => {
    expect(formatHeavyRunLines(runs, 'en', 'Asia/Seoul', '2027-12-16')).toEqual([
      'heavy runs (A~B = from A through B; Saturn, Uranus, Neptune or Pluto conjunct, square or opposite a natal planet, angle or Chiron within 3°; gaps under 3 weeks joined):',
      '  Saturn(t): now~2027-04-05 (Jupiter) · 2027-05-03~past 2027-12-16 (Moon)',
      '  Pluto(t): now~past 2027-12-16 (ASC)',
    ])
  })

  it('KO: the same in Korean', () => {
    const ko = heavyRunsOf(
      [win('Saturn', 'Jupiter', '2026-12-17', '2027-04-05', { startsIn: true })],
      'ko'
    )
    const lines = formatHeavyRunLines(ko, 'ko', 'Asia/Seoul', '2027-12-16')
    expect(lines[0]).toMatch(/^무거운 구간 \(/)
    expect(lines[1]).toMatch(/^ {2}토성\(t\): 지금~2027-04-05 \(목성\)$/)
    expect(
      formatHeavyRunLines(
        heavyRunsOf([win('Pluto', 'ASC', '2027-01-23', '2027-12-17', { open: true })], 'ko'),
        'ko',
        'Asia/Seoul',
        '2027-12-16'
      )[1]
    ).toMatch(/: 2027-01-23~2027-12-16 이후까지 \(/)
  })

  it('no runs, no block', () => {
    expect(formatHeavyRunLines([], 'en', 'Asia/Seoul', '2027-12-16')).toEqual([])
  })
})
