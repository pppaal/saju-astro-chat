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
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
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
      grade: {
        tone: 'mixed',
        month: 12,
        share: 'About 9 of 10 parts saju, 1 part astrology.',
      },
    })
    expect(r.line).toBe(
      'Your saju and astrology both bring up work today: tasks can start and stall.'
    )
    expect(r.caption).toBe(
      "Saju: today's Monkey pulls against your birth-month Tiger · Astrology: Moon in step with your career point"
    )
    expect(r.why).toContain(
      'In astrology: the Moon is in step with your career point around 10:38 am (Seoul time). In astrology your career point stands for work and standing.'
    )
    expect(r.why).toContain('Both bring up work.')
    // cal4 plan §3: the 4-in-10 base rate lives only in the fold's 'Do they agree?', not here.
    expect(r.why.join(' ')).not.toMatch(/4 in 10/)
    expect(r.why).toContain('Graded on a curve: an in-between day for you in December.')
    // The share line is the card's own string (PlainEvidence.share.text), so the two never disagree.
    expect(r.why).toContain('About 9 of 10 parts saju, 1 part astrology.')
    expect(r.why.join(' ')).not.toMatch(/mostly from your saju/)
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
      'Your saju brings up home and family today: support from people close to you tends to come easily.'
    )
    expect(s.caption).toBe("Saju: today's Earth feeds your Metal")
    expect(s.why[1]).toBe(
      'Astrology brings up a different area, love and people: the Moon is in harmony with your birth Venus around 1:20 pm (Seoul time). In astrology your Venus stands for love and the people you like.'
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

  it('splits every framed line into area + rest (lineParts), and the rest is the line without its frame', () => {
    const FRAME_EN =
      /^(?:Your saju and astrology both bring up|Your saju brings up|Astrology brings up) (.+?) today: (.+)$/
    const FRAME_KO = /^오늘(?:은 사주와 점성 모두| 사주는| 점성은) (.+?) 이야기를 꺼내요\. (.+)$/
    const seen = { en: new Set<string>(), ko: new Set<string>() }
    for (const { x, locale, r } of renders) {
      if (x.case === 'quiet') {
        expect(r.lineParts, r.line).toBeUndefined()
        continue
      }
      const m = (locale === 'ko' ? FRAME_KO : FRAME_EN).exec(r.line)
      expect(m, r.line).not.toBeNull()
      expect(r.lineParts?.area).toBe(m![1])
      // EN 은 첫 글자만 대문자로(문장 첫머리가 된다), KO 는 줄의 끝 글 그대로.
      const rest = m![2]
      expect(r.lineParts?.rest).toBe(locale === 'ko' ? rest : rest[0].toUpperCase() + rest.slice(1))
      seen[locale].add(r.line.split(r.lineParts!.area)[0])
    }
    // 세 틀 모두 — both · saju · astrology — ko/en.
    expect(seen.en.size).toBe(3)
    expect(seen.ko.size).toBe(3)
  })

  it('lineParts for the spec days: both, split and quiet', () => {
    const r = renderDayCross(
      {
        case: 'both',
        area: 'work',
        texture: 'mix',
        want: 'lean+',
        saju: touch('지지충', 'month', '申', '寅'),
        sky: sky({ area: 'work', sign: 1 }, { target: 'MC', aspect: 'sextile', time: '10:38' }),
      },
      'en',
      { timeZone: 'Asia/Seoul' }
    )
    expect(r.lineParts).toEqual({ area: 'work', rest: 'Tasks can start and stall.' })
    const ko = renderDayCross(
      { case: 'sajuOnly', area: 'home', texture: '+', want: '+', saju: theme('정인', 3) },
      'ko',
      { timeZone: 'Asia/Seoul' }
    )
    expect(ko.line.endsWith(ko.lineParts!.rest)).toBe(true)
    expect(ko.lineParts!.area).toBe('집과 가족')
    const quiet = renderDayCross(
      { case: 'quiet', area: null, texture: '0', want: '+', theme: theme('편인', 0) },
      'en',
      { timeZone: 'UTC' }
    )
    expect(quiet.lineParts).toBeUndefined()
  })

  it('a push-pull saju fact against the lead sign reads as pulled two ways', () => {
    const c: DayCross = {
      case: 'sajuOnly',
      area: 'you',
      texture: '-',
      want: 'lean-',
      saju: theme('정관', -2, 'you'),
    }
    const plain = renderDayCross(c, 'en', { timeZone: 'Asia/Seoul' })
    const mix = renderDayCross(c, 'en', { timeZone: 'Asia/Seoul', leadPushPull: true })
    expect(mix.line).toBe('Your saju brings up your own pace today: you may feel pulled two ways.')
    expect(plain.line).not.toBe(mix.line)
    expect(mix.line).not.toMatch(/swing/)
  })

  it('without a birth time, a Moon contact to a personal planet gets a part of day, not minutes', () => {
    const c: DayCross = {
      case: 'skyOnly',
      area: 'people',
      texture: '-',
      want: '-',
      sky: sky(
        { area: 'people', sign: -1 },
        { target: 'Mars', aspect: 'opposition', time: '11:25' }
      ),
    }
    const tu = renderDayCross(c, 'en', { timeZone: 'America/Los_Angeles', timeUnknown: true })
    const known = renderDayCross(c, 'en', { timeZone: 'America/Los_Angeles' })
    expect(tu.why.join(' ')).toMatch(/late morning/)
    expect(tu.why.join(' ')).not.toMatch(/11:25/)
    expect(known.why.join(' ')).toMatch(/11:25 am/)
    // Slow planets keep their clock time even without a birth time.
    const slow = renderDayCross(
      { ...c, sky: sky({ area: 'people', sign: -1 }, { target: 'Pluto', time: '11:57' }) },
      'en',
      { timeZone: 'America/Los_Angeles', timeUnknown: true }
    )
    expect(slow.why.join(' ')).toMatch(/11:57 am/)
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
    // review M4: the house number stays out of the plain sentence (the product's five-area table
    // reads oddly against astrology convention) and lives in Chart details.
    expect(house.why[0]).not.toMatch(/house\)/)
    expect(house.why[0]).toContain('It is passing your ideas zone.')
    expect(house.why[0]).toContain('(Los Angeles time)')
    expect(house.details[0]).toContain('in house 3 (3rd, whole sign)')
    expect(house.why).toContain(
      "In your saju: today's pillar does not pair with or pull against your birth chart."
    )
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
    expect(ko.why).toContain('점성에서: 오늘은 내 차트와 정확히 맞닿는 접촉이 없어요.')
  })

  it("never reads 'point at you' or 'at you:' (review F7)", () => {
    for (const { r, locale } of renders) {
      if (locale !== 'en') continue
      expect(r.line, r.line).not.toMatch(/point(s)? at you\b|at you:|bring(s)? up you\b/)
    }
  })

  // 실사이트: 오늘이 아닌 날(undateText: today → that day)에 'Your saju brings up ideas and making that day'
  // 가 'making that day' 로 읽혔다. 'brings up' 뒤 영역 말은 명사구로(ideas and creative work).
  it("'brings up' reads as a noun phrase on today and on any other day (live: 'making that day')", () => {
    const flagged = new Set<string>()
    for (const { r, locale } of renders) {
      if (locale !== 'en') continue
      for (const s of [r.line, ...r.why]) {
        for (const t of [s, undateText(s, false)]) {
          // 'bring(s) up' 의 목적어(콜론 앞)만 본다 — 콜론 뒤 'making things …' 는 정상 문장.
          if (/\bbrings? up\b[^:]*\bmaking\b/.test(t)) flagged.add(t)
        }
      }
    }
    expect([...flagged].slice(0, 5)).toEqual([])
    const making: DayCross = {
      case: 'sajuOnly',
      area: 'making',
      texture: '+',
      want: '+',
      saju: theme('식신', 3, 'making'),
    }
    const line = renderDayCross(making, 'en', { timeZone: 'America/New_York' }).line
    expect(line).toMatch(/^Your saju brings up ideas and creative work today: /)
    expect(undateText(line, false)).toMatch(
      /^Your saju brings up ideas and creative work that day: /
    )
    for (const c of ['both', 'splitSky', 'skyOnly'] as const) {
      const x: DayCross =
        c === 'both'
          ? { ...making, case: c, sky: sky({ kind: 'house', area: 'making' }, { house: 3 }) }
          : c === 'splitSky'
            ? {
                case: c,
                area: 'people',
                texture: '+',
                want: '+',
                sky: sky(),
                other: theme('식신', 3, 'making'),
              }
            : { case: c, area: 'making', texture: '+', want: '+', sky: sky({ area: 'making' }) }
      const out = renderDayCross(x, 'en', { timeZone: 'America/New_York' })
      for (const t of [out.line, ...out.why].map((v) => undateText(v, false)))
        expect(t, t).not.toMatch(/ideas and making|making that day/)
    }
    // KO 는 그대로(생각과 만들기).
    expect(renderDayCross(making, 'ko', { timeZone: 'Asia/Seoul' }).line).toContain('생각과 만들기')
    // 괄호 라벨 · 근거 카드 · 상담 데이터도 같은 이름(한 영역 = 한 이름).
    expect(AREA_WORD.making.en).toBe('ideas and creative work')
    expect(AREA_WORD.making.ko).toBe('생각과 만들기')
  })

  it('names the point actually hit when the contact is opposite an angle (review M4)', () => {
    const r = renderDayCross(
      {
        case: 'skyOnly',
        area: 'home',
        texture: '-',
        want: '-',
        sky: sky({ area: 'home', sign: -1 }, { target: 'MC', aspect: 'opposition', time: '09:40' }),
      },
      'en',
      { timeZone: 'Asia/Seoul' }
    )
    expect(r.why[0]).toBe(
      'In astrology: the Moon is on the base of your chart (opposite your career point) around 9:40 am (Seoul time). In astrology the base of your chart stands for home and roots.'
    )
  })

  it('says a trio already in the chart is joined, not completed (review L7)', () => {
    const base = touch('지지삼합', 'dayBranch', '亥', '未')
    const trio = {
      ...base,
      relation: { ...base.relation!, extra: { element: '목' as const, trio: ['亥', '卯', '未'] } },
    }
    const cross: DayCross = {
      case: 'sajuOnly',
      area: 'people',
      texture: '+',
      want: '+',
      saju: trio,
    }
    const fresh = renderDayCross(cross, 'en', { timeZone: 'Asia/Seoul' })
    expect(fresh.caption).toBe("Saju: today's Pig joins your Rabbit and Goat")
    const held = renderDayCross({ ...cross, saju: { ...trio, trioInChart: true } }, 'en', {
      timeZone: 'Asia/Seoul',
    })
    expect(held.caption).toBe("Saju: today's Pig joins the trio in your chart")
    expect(held.why[0]).toContain(
      "today's Pig joins the Pig–Rabbit–Goat trio already in your chart."
    )
  })
})
