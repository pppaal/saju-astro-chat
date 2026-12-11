/**
 * day cross v2 문구 — 모든 조합을 렌더해 정직 게이트를 건다(cal3 cross-v2-spec §4·§6).
 *  - 약속·공포·돈·건강·법·안전·여행·'피하라'·'the sky'·'because/why' 없음(시트 줄·캡션·왜 패널).
 *  - 영어 줄·캡션·왜 패널에 한글 없음(한국어 읽기는 Chart details 에만).
 *  - ko/en 표가 같은 키를 갖는다.
 */
import { describe, it, expect } from 'vitest'
import {
  renderDayCross,
  AREA_WORD,
  TENDENCY_BY_AREA,
  TENDENCY_BY_TEN_GOD,
  THEME_BY_TEN_GOD,
} from '@/lib/calendar-engine/plain/dayCrossWords'
import {
  AREAS,
  type DayCross,
  type DayCrossCase,
  type SajuSide,
  type SkySide,
  type Texture,
} from '@/lib/calendar-engine/plain/dayCross'
import type { ExactContact } from '@/lib/calendar-engine/exactContacts'
import type { LuckRelation } from '@/lib/saju/currentUnse'

const BANNED_EN =
  /\b(money|cash|income|invest\w*|wealth|financ\w*|health\w*|doctor|ill|sick\w*|illness|legal|lawsuit|contract|safety|safe|accident|danger\w*|risk\w*|travel\w*|avoid\w*|because|why|will (?:happen|bring|be)|guarantee\w*|definitely|certainly|must|warning|disaster|doom)\b|the sky/i
const BANNED_KO =
  /돈|재물|투자|건강|병원|질병|소송|법적|계약|안전|사고|위험|여행|피하|반드시|틀림없|확실히|경고|재앙/
const HANGUL = /[\u3131-\u318e\uac00-\ud7a3]/

const TEXTURES: Texture[] = ['+', '-', 'mix', '0']
const TEN_GODS = Object.keys(THEME_BY_TEN_GOD)

function contact(over: Partial<ExactContact> = {}): ExactContact {
  return {
    body: 'Moon',
    target: 'Venus',
    aspect: 'trine',
    at: '2026-12-20T04:20Z',
    date: '2026-12-20',
    time: '13:20',
    house: 7,
    polarity: 2,
    ...over,
  }
}
const sky = (over: Partial<SkySide> = {}, c: Partial<ExactContact> = {}): SkySide => ({
  side: 'sky',
  kind: 'point',
  area: 'people',
  sign: 1,
  contact: contact(c),
  driverRank: null,
  ...over,
})
const touch = (
  kind: LuckRelation['kind'],
  palace: SajuSide['palace'],
  luckChar: string,
  natalChar: string,
  over: Partial<SajuSide> = {}
): SajuSide => ({
  side: 'saju',
  kind: 'touch',
  area: 'work',
  sign: -1,
  relation: {
    kind,
    natalPillar:
      palace === 'dayStem' || palace === 'dayBranch'
        ? 'day'
        : palace === 'hour'
          ? 'time'
          : (palace as 'year' | 'month'),
    luckChar,
    natalChar,
  },
  palace,
  driverRank: 0,
  ...over,
})
const theme = (tenGod: string, pol: number, area: SajuSide['area'] = 'home'): SajuSide => ({
  side: 'saju',
  kind: 'theme',
  area,
  sign: pol > 0 ? 1 : pol < 0 ? -1 : 0,
  tenGod,
  tenGodPolarity: pol,
  dayElement: '토',
  dayMasterElement: '금',
  driverRank: 0,
})

/** 모든 경우 × 영역 × 결 × (관계 · 십성) 조합. */
function allCrosses(): DayCross[] {
  const out: DayCross[] = []
  const sajus: SajuSide[] = [
    touch('지지충', 'month', '申', '寅'),
    touch('천간충', 'dayStem', '甲', '庚'),
    touch('지지형', 'dayBranch', '寅', '巳'),
    touch('원진', 'year', '子', '未'),
    touch('지지파', 'hour', '午', '卯'),
    touch('지지해', 'year', '子', '未'),
    touch('지지육합', 'dayBranch', '戌', '卯', {
      sign: 1,
      formedElement: '화',
      elementRole: 'useful',
    }),
    touch('반합', 'month', '寅', '午', { sign: -1, formedElement: '화', elementRole: 'avoid' }),
    touch('천간합', 'dayStem', '戊', '癸', { sign: 1, formedElement: '화' }),
    {
      ...touch('지지삼합', 'year', '亥', '卯', { sign: 1, formedElement: '목' }),
      relation: {
        kind: '지지삼합',
        natalPillar: 'year',
        luckChar: '亥',
        natalChar: '卯',
        extra: { element: '목', trio: ['亥', '卯', '未'] },
      },
    },
    ...TEN_GODS.flatMap((tg) => [theme(tg, 3), theme(tg, -2), theme(tg, 0)]),
  ]
  const skies: SkySide[] = [
    sky(),
    sky({ area: 'work' }, { target: 'MC', aspect: 'square', polarity: -2 }),
    sky({ area: 'people' }, { target: 'Ascendant', aspect: 'opposition', body: 'Mercury' }),
    sky({ area: 'home' }, { target: 'MC', aspect: 'opposition', body: 'Sun', time: '00:05' }),
    sky({ area: 'home' }, { target: 'Moon', aspect: 'conjunction', body: 'Venus' }),
    sky({ kind: 'house', area: 'making' }, { target: 'Neptune', house: 3, body: 'Mars' }),
    sky({ kind: 'house', area: 'home' }, { target: 'Pluto', house: 12, time: '12:00' }),
  ]
  const cases: DayCrossCase[] = ['both', 'splitSaju', 'splitSky', 'sajuOnly', 'skyOnly']
  for (const c of cases) {
    for (const area of AREAS) {
      for (const texture of TEXTURES) {
        for (const s of sajus) {
          for (const k of skies) {
            const base = { case: c, area, texture, want: '+' as const }
            if (c === 'both') out.push({ ...base, saju: { ...s, area }, sky: { ...k, area } })
            else if (c === 'splitSaju') out.push({ ...base, saju: s, other: k })
            else if (c === 'splitSky') out.push({ ...base, sky: k, other: s })
            else if (c === 'sajuOnly') out.push({ ...base, saju: s })
            else out.push({ ...base, sky: k })
          }
        }
      }
    }
  }
  for (const tg of TEN_GODS) {
    out.push({ case: 'quiet', area: null, texture: '0', want: '+', theme: theme(tg, 0) })
  }
  return out
}

describe('dayCrossWords tables', () => {
  it('every area, texture and ten god has both ko and en', () => {
    for (const a of AREAS) {
      expect(AREA_WORD[a].ko && AREA_WORD[a].en).toBeTruthy()
      for (const t of TEXTURES) {
        expect(TENDENCY_BY_AREA[a][t].ko).toBeTruthy()
        expect(TENDENCY_BY_AREA[a][t].en).toBeTruthy()
      }
    }
    for (const tg of TEN_GODS) {
      for (const t of TEXTURES) {
        expect(TENDENCY_BY_TEN_GOD[tg][t].ko).toBeTruthy()
        expect(TENDENCY_BY_TEN_GOD[tg][t].en).toBeTruthy()
      }
    }
  })

  it('tendencies are tendencies, never promises (en: tend to / can / may / in focus)', () => {
    const lines = [
      ...AREAS.flatMap((a) => TEXTURES.map((t) => TENDENCY_BY_AREA[a][t].en)),
      ...TEN_GODS.flatMap((tg) => TEXTURES.map((t) => TENDENCY_BY_TEN_GOD[tg][t].en)),
    ]
    for (const l of lines) {
      expect(l, l).toMatch(/\b(tends? to|can|may|focus|comes? easily|come in bursts|pick your)\b/)
    }
  })
})

describe('renderDayCross', () => {
  const crosses = allCrosses()
  const renders = crosses.flatMap((x) => [
    { x, locale: 'en' as const, r: renderDayCross(x, 'en', { timeZone: 'America/New_York' }) },
    { x, locale: 'ko' as const, r: renderDayCross(x, 'ko', { timeZone: 'Asia/Seoul' }) },
  ])

  it('renders a line for every combination', () => {
    expect(crosses.length).toBeGreaterThan(5000)
    for (const { r } of renders) expect(r.line.length).toBeGreaterThan(10)
  })

  it('passes the honesty gate on the sheet line, caption and Why panel', () => {
    const flagged = new Set<string>()
    for (const { locale, r } of renders) {
      for (const s of [r.line, r.caption, ...r.why]) {
        if (locale === 'en' ? BANNED_EN.test(s) : BANNED_KO.test(s)) flagged.add(s)
      }
    }
    expect([...flagged].slice(0, 5)).toEqual([])
  })

  it('English sheet line, caption and Why panel carry no Hangul', () => {
    const flagged = new Set<string>()
    for (const { locale, r } of renders) {
      if (locale !== 'en') continue
      for (const s of [r.line, r.caption, ...r.why]) if (HANGUL.test(s)) flagged.add(s)
    }
    expect([...flagged].slice(0, 5)).toEqual([])
  })

  it('sheet line stays short (at most 22 words in English)', () => {
    for (const { locale, r } of renders) {
      if (locale === 'en') expect(r.line.split(/\s+/).length, r.line).toBeLessThanOrEqual(22)
    }
  })

  it('every clock time names its zone', () => {
    for (const { r } of renders) {
      for (const w of r.why) {
        if (/\d:\d\d/.test(w)) expect(w, w).toMatch(/\((New York time|서울 시간)\)/)
      }
    }
  })

  it('words a BOTH day, a split day and a quiet day the way the spec shows', () => {
    const both: DayCross = {
      case: 'both',
      area: 'work',
      texture: 'mix',
      want: 'lean+',
      saju: touch('지지충', 'month', '申', '寅'),
      sky: sky({ area: 'work', sign: 1 }, { target: 'MC', aspect: 'sextile', time: '10:38' }),
    }
    const r = renderDayCross(both, 'en', {
      timeZone: 'Asia/Seoul',
      grade: { tone: 'mixed', month: 12 },
    })
    expect(r.line).toBe('Both point at work today: tasks can start and stall.')
    expect(r.caption).toBe(
      'Saju: Monkey–Tiger clash · Astrology: Moon in step with your career point'
    )
    expect(r.why).toContain(
      'In astrology: the Moon is in step with your career point around 10:38 am (Seoul time). In astrology your career point stands for work and standing.'
    )
    expect(r.why).toContain('Both charts land on work.')
    expect(r.why).toContain('Graded on a curve: an in-between day for you in December.')
    expect(r.why).toContain('The grade comes mostly from your saju; astrology adds a little.')
    expect(r.details[0]).toBe('申寅沖 · jiji-chung (지지충) · natal month pillar → Work')

    const split: DayCross = {
      case: 'splitSaju',
      area: 'home',
      texture: '+',
      want: '+',
      saju: theme('정인', 3),
      other: sky({ area: 'people' }, { time: '13:20' }),
    }
    const s = renderDayCross(split, 'en', { timeZone: 'Asia/Seoul' })
    expect(s.line).toBe(
      'Your saju points at home and family today: support from people close to you tends to come easily.'
    )
    expect(s.caption).toBe("Saju: today's Earth feeds your Metal")
    expect(s.why[1]).toBe(
      'Astrology points at love and people instead: the Moon is in harmony with your birth Venus around 1:20 pm (Seoul time). In astrology your Venus stands for love and the people you like.'
    )

    const quiet = renderDayCross(
      { case: 'quiet', area: null, texture: '0', want: '+', theme: theme('편인', 0) },
      'en',
      { timeZone: 'UTC' }
    )
    expect(quiet.line).toBe(
      "A quiet day in both charts. Today's saju theme: learning and alone time."
    )
    expect(quiet.caption).toBe('')
  })

  it('uses correct English ordinals and Korean particles', () => {
    const house = renderDayCross(
      {
        case: 'skyOnly',
        area: 'making',
        texture: '-',
        want: 'lean-',
        sky: sky({ kind: 'house', area: 'making', sign: -1 }, { target: 'Uranus', house: 3 }),
      },
      'en',
      { timeZone: 'America/Los_Angeles' }
    )
    expect(house.why[0]).toContain('(3rd house)')
    expect(house.why[0]).toContain('(Los Angeles time)')
    const ko = renderDayCross(
      {
        case: 'sajuOnly',
        area: 'work',
        texture: '-',
        want: '-',
        saju: touch('지지충', 'month', '申', '寅'),
      },
      'ko',
      { timeZone: 'Asia/Seoul' }
    )
    expect(ko.why[0]).toBe(
      '내 사주에서: 오늘의 원숭이가 내 태어난 달의 호랑이와 부딪혀요. 사주에서 월주는 일과 바깥 세상을 뜻해요.'
    )
  })
})
