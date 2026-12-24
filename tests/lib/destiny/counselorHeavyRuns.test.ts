/**
 * 느린 구간(slow runs) — 3차 블라인드(chat10 r3): 접촉 하나가 오브를 벗어나는 날을 그 행성의 무게가
 * 걷히는 날로 읽었다('토성은 2월 말 풀린다' — 그날 토성은 금성에 정확, 이어 카이런·해왕성·달). 엔진이
 * 토성~명왕성의 합·긴장·대립 3° 창을 천체별로 잇고(3주 안의 틈은 한 구간), 그 끝을 적는다.
 */
import { describe, it, expect } from 'vitest'
import {
  formatHeavyRunLines,
  heavyRunsOf,
  HEAVY_GAP_DAYS,
  oppositeAngleGloss,
  skyAreaOf,
  skyByArea,
} from '@/lib/destiny/counselorTiming'
import type { ExactHit, HardWindow } from '@/lib/destiny/skyScan'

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
      targets: ['[square] Jupiter', '[square] Venus', '[square] Chiron'],
    })
    expect(runs[1]).toMatchObject({
      startMs: ms('2027-05-03'),
      open: true,
      targets: ['[square] Moon'],
    })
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
    expect(r.targets).toEqual(['[square] ~Venus'])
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
      'slow runs (A~B = from A through B; Saturn, Uranus, Neptune or Pluto conjunct, square or opposite a natal planet, angle or Chiron within 3°; gaps under 3 weeks joined):',
      '  Saturn(t): now~2027-04-05 ([square] Jupiter) · 2027-05-03~past 2027-12-16 ([square] Moon)',
      '  Pluto(t): now~past 2027-12-16 ([square] ASC)',
    ])
  })

  it('KO: the same in Korean', () => {
    const ko = heavyRunsOf(
      [win('Saturn', 'Jupiter', '2026-12-17', '2027-04-05', { startsIn: true })],
      'ko'
    )
    const lines = formatHeavyRunLines(ko, 'ko', 'Asia/Seoul', '2027-12-16')
    expect(lines[0]).toMatch(/^느린 구간 \(/)
    expect(lines[1]).toMatch(/^ {2}토성\(t\): 지금~2027-04-05 \(\[긴장\] 목성\)$/)
    expect(
      formatHeavyRunLines(
        heavyRunsOf([win('Pluto', 'ASC', '2027-01-23', '2027-12-17', { open: true })], 'ko'),
        'ko',
        'Asia/Seoul',
        '2027-12-16'
      )[1]
    ).toMatch(/: 2027-01-23~2027-12-16 이후까지 \(/)
  })

  it('gives a point that is touched twice both of its own spans, never the span of the run', () => {
    const twice = heavyRunsOf(
      [
        win('Saturn', 'Sun', '2027-01-01', '2027-02-01'),
        win('Saturn', 'Moon', '2027-01-20', '2027-05-01'),
        win('Saturn', 'Sun', '2027-04-20', '2027-06-01'),
      ],
      'ko'
    )
    expect(formatHeavyRunLines(twice, 'ko', 'Asia/Seoul', '2027-12-16')[1]).toBe(
      '  토성(t): 2027-01-01~2027-06-01 ([긴장] 태양 2027-01-01~2027-02-01, 2027-04-20~2027-06-01, [긴장] 달 2027-01-20~2027-05-01)'
    )
  })

  it('no runs, no block', () => {
    expect(formatHeavyRunLines([], 'en', 'Asia/Seoul', '2027-12-16')).toEqual([])
  })

  // 4차 블라인드(chat10 r5): '1월 17·22일 정점'을 사랑(토성-금성, 정점 2/24)에도 붙였다 — 점마다 그 구간
  // 안의 첫 정확 날짜를 붙인다(구간 밖·다른 점·부드러운 각은 무시).
  it('puts each point’s first exact date inside the run after it', () => {
    const hit = (target: string, ymd: string, aspect = 'square'): ExactHit =>
      ({
        body: 'Saturn',
        aspect,
        target,
        varies: false,
        instantMs: ms(ymd),
        ymd,
        retro: false,
      }) as ExactHit
    const sat = heavyRunsOf(
      [
        win('Saturn', 'Jupiter', '2026-12-17', '2027-02-24', { startsIn: true }),
        win('Saturn', 'Venus', '2027-01-22', '2027-04-05'),
      ],
      'en'
    )
    expect(
      formatHeavyRunLines(sat, 'en', 'Asia/Seoul', '2027-12-16', [
        hit('Venus', '2027-03-20'),
        hit('Venus', '2027-02-24'),
        hit('Jupiter', '2027-01-22'),
        hit('Jupiter', '2027-06-01'), // after the run
        hit('Venus', '2027-02-01', 'trine'), // not a hard contact
      ])[1]
    ).toBe(
      '  Saturn(t): now~2027-04-05 ([square] Jupiter now~2027-02-24 exact 2027-01-22, [square] Venus 2027-01-22~2027-04-05 exact 2027-02-24)'
    )
  })
})

// 4차 블라인드(chat10 r5, KO): '명왕성 [대립] 상승점'을 '짝의 자리를 맞은편에서 누른다'로 거꾸로 읽었다 —
// 상승점과 마주 선 행성은 짝의 자리 위, 중천점과 마주 서면 집의 자리 위. 무거운 구간·하늘엔 그 쉬운 이름.
describe('opposite angles and the part of life a heavy contact touches', () => {
  it('names the point a planet opposite the ASC or MC sits on', () => {
    expect(oppositeAngleGloss('ASC', 'opposition', 'en')).toBe('partnership point')
    expect(oppositeAngleGloss('Ascendant', 'opposition', 'ko')).toBe('짝의 자리')
    expect(oppositeAngleGloss('MC', 'opposition', 'en')).toBe('home point')
    expect(oppositeAngleGloss('ASC', 'square', 'en')).toBeNull()
    expect(oppositeAngleGloss('Sun', 'opposition', 'en')).toBeNull()
    const [r] = heavyRunsOf(
      [win('Pluto', 'ASC', '2027-01-01', '2027-03-01', { aspect: 'opposition' })],
      'ko'
    )
    expect(r.targets).toEqual(['짝의 자리 위'])
  })

  it('maps each point to love, work or home (opposite angles flip)', () => {
    expect(skyAreaOf('Venus', 'square')).toBe('people')
    expect(skyAreaOf('ASC', 'opposition')).toBe('people')
    expect(skyAreaOf('ASC', 'conjunction')).toBeNull() // their own pace: left to the slow runs
    expect(skyAreaOf('MC', 'conjunction')).toBe('work')
    expect(skyAreaOf('MC', 'opposition')).toBe('home')
    expect(skyAreaOf('Moon', 'square')).toBe('home')
    expect(skyAreaOf('Jupiter', 'square')).toBe('work')
    expect(skyAreaOf('Sun', 'square')).toBeNull()
    expect(skyAreaOf('Mercury', 'square')).toBeNull()
    expect(skyAreaOf('Chiron', 'square')).toBeNull()
  })

  it('groups the heavy windows by part of life, one item per contact with its own span, open ends past the last day', () => {
    const sky = skyByArea(
      [
        win('Saturn', 'Venus', '2027-01-22', '2027-03-21'),
        win('Pluto', 'ASC', '2026-12-17', '2027-12-17', {
          aspect: 'opposition',
          startsIn: true,
          open: true,
        }),
        win('Saturn', 'MC', '2027-04-14', '2027-06-06', { aspect: 'conjunction' }),
        win('Saturn', 'Jupiter', '2027-05-20', '2027-07-01'),
        win('Saturn', 'MC', '2027-10-15', '2027-12-17', { aspect: 'conjunction', open: true }),
        win('Neptune', 'Mercury', '2026-12-17', '2027-02-15', { startsIn: true }),
      ],
      'en',
      'Asia/Seoul',
      '2027-12-16'
    )
    expect(sky).toEqual({
      people: [
        'Pluto now~past 2027-12-16 (on the partnership point)',
        'Saturn 2027-01-22~2027-03-21 ([square] Venus)',
      ],
      work: [
        'Saturn 2027-04-14~2027-06-06 ([conjunction] MC)',
        'Saturn 2027-05-20~2027-07-01 ([square] Jupiter)',
        'Saturn 2027-10-15~past 2027-12-16 ([conjunction] MC)',
      ],
    })
  })

  // 스타일 C 사실 점검: 일의 하늘(토성-목성, 지금~2/24)을 말하며 토성 무거운 구간 전체의 끝(4/5)을
  // 끌어왔다 — 그 영역 항목에 점마다 그 구간 안의 첫 정확 날짜(정점)를 붙여 시작·끝·정점을 한 곳에 둔다.
  it('puts each point’s first exact date inside that part of life’s run after it', () => {
    const hit = (target: string, ymd: string, aspect = 'square'): ExactHit =>
      ({
        body: 'Saturn',
        aspect,
        target,
        varies: false,
        instantMs: ms(ymd),
        ymd,
        retro: false,
      }) as ExactHit
    const windows = [
      win('Saturn', 'Jupiter', '2026-12-17', '2027-02-24', { startsIn: true }),
      win('Saturn', 'Venus', '2027-01-22', '2027-04-05'),
    ]
    const peaks = [
      hit('Jupiter', '2027-01-22'),
      hit('Venus', '2027-02-24'),
      hit('Venus', '2027-03-20'),
      hit('Jupiter', '2027-06-01'), // after the work run
      hit('Venus', '2027-02-01', 'trine'), // not a hard contact
    ]
    expect(skyByArea(windows, 'en', 'Asia/Seoul', '2027-12-16', peaks)).toEqual({
      people: ['Saturn 2027-01-22~2027-04-05 ([square] Venus 2027-02-24)'],
      work: ['Saturn now~2027-02-24 ([square] Jupiter 2027-01-22)'],
    })
    expect(skyByArea(windows, 'ko', 'Asia/Seoul', '2027-12-16', peaks).work).toEqual([
      '토성 지금~2027-02-24 ([긴장] 목성 2027-01-22)',
    ])
    // without peaks the items stay as before
    expect(skyByArea(windows, 'en', 'Asia/Seoul', '2027-12-16').work).toEqual([
      'Saturn now~2027-02-24 ([square] Jupiter)',
    ])
  })

  // 스타일 C 사실 점검(KO): '(금성)'만 적힌 토성 사각을 '토성이 금성 위에'로, '(짝의 자리)'를 '짝의
  // 자리 맞은편'으로 읽었다 — 줄에 관계어를 적는다('[긴장] 금성', '짝의 자리 위').
  it('names the aspect on each point, in both languages', () => {
    const windows = [
      win('Saturn', 'Venus', '2027-01-22', '2027-03-21'),
      win('Pluto', 'ASC', '2026-12-17', '2027-12-17', {
        aspect: 'opposition',
        startsIn: true,
        open: true,
      }),
    ]
    expect(skyByArea(windows, 'ko', 'Asia/Seoul', '2027-12-16').people).toEqual([
      '명왕성 지금~2027-12-16 이후까지 (짝의 자리 위)',
      '토성 2027-01-22~2027-03-21 ([긴장] 금성)',
    ])
    expect(skyByArea(windows, 'en', 'Asia/Seoul', '2027-12-16').people).toEqual([
      'Pluto now~past 2027-12-16 (on the partnership point)',
      'Saturn 2027-01-22~2027-03-21 ([square] Venus)',
    ])
  })
})
