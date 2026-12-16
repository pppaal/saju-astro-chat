/**
 * 신년 리포트 v3 — 글쓴이 필드 검사(validate.ts) + 필드별 템플릿 대체(calendarTemplates.ts).
 *  - 템플릿은 스스로 검사를 통과한다(A/B/C × en/ko) — 대체가 다시 걸리지 않는다.
 *  - 손으로 쓴 A 의 v3 JSON(설계 시안 content/A.json 을 v3 로 옮긴 것, 실제 모델 호출 없이)이
 *    문제 0개로 통과하고 본문 길이 약 400단어 안에 든다.
 *  - 규칙마다: 쉬운 말 · ref 의 엔진 날짜 · 시각 · 결(agree/clear) · your call · 행동 · 강조 ·
 *    한자/한글 · 공유 한 줄 · 칩. 걸린 필드만 템플릿으로 바뀐다.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  buildYearCalendar,
  type YearCalendar,
  type YearCalendarFacts,
} from '@/lib/destiny/yearReport/calendarModel'
import { templateYearCalendarText } from '@/lib/destiny/yearReport/calendarTemplates'
import type { CrossTimeline } from '@/lib/destiny/yearReport/crossTimeline'
import type { YearCalendarText } from '@/lib/destiny/yearReport/reportSchema'
import {
  applyYearCalendarFallbacks,
  checkYearCalendarText,
  summarizeYearCalendarCheck,
  yearCalendarAllowed,
  yearCalendarMainSize,
  YEAR_CALENDAR_MAIN_CAP,
} from '@/lib/destiny/yearReport/validate'

const NOW = new Date('2027-01-20T17:00:00Z')
const FIX = join(__dirname, '../../fixtures/yearReport')
const calOf = (p: 'A' | 'B' | 'C'): YearCalendar => {
  const fx = JSON.parse(readFileSync(join(FIX, `${p}.json`), 'utf-8')) as {
    cross: CrossTimeline
    facts: YearCalendarFacts
  }
  return buildYearCalendar(fx.cross, fx.facts, fx.cross.datesTz, NOW)
}
const CAL = { A: calOf('A'), B: calOf('B'), C: calOf('C') }
const A_WRITER = JSON.parse(
  readFileSync(join(FIX, 'A.writer.en.json'), 'utf-8')
) as YearCalendarText
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const kinds = (c: ReturnType<typeof checkYearCalendarText>, path: string) =>
  c.problems.filter((p) => p.path === path).map((p) => p.kind)

describe('templates pass their own validator', () => {
  for (const p of ['A', 'B', 'C'] as const)
    for (const lang of ['en', 'ko'] as const)
      it(`${p} ${lang}`, () => {
        const cal = CAL[p]
        const t = templateYearCalendarText(cal, lang)
        const c = checkYearCalendarText(t, cal, lang)
        expect(c.problems).toEqual([])
        expect(c.warnings).toEqual([])
        expect(yearCalendarMainSize(t, cal, lang)).toBeLessThanOrEqual(YEAR_CALENDAR_MAIN_CAP[lang])
        // 엔진 ref 마다 한 벌
        expect(t.stretches.map((s) => s.ref)).toEqual(cal.stretches.map((s) => s.ref))
        expect(t.days.map((d) => d.ref)).toEqual(cal.days.map((d) => d.ref))
        expect(Object.keys(t.months)).toEqual(cal.months.map((m) => m.key))
        expect(t.yourCall === null).toBe(cal.calls.length === 0)
        // 템플릿 글에 한자 없음, 영어엔 한글도 없음
        const flat = JSON.stringify(t)
        expect(flat).not.toMatch(/[一-鿿]/)
        if (lang === 'en') expect(flat).not.toMatch(/[가-힣]/)
      })

  it('templates are deterministic', () => {
    expect(templateYearCalendarText(CAL.A, 'en')).toEqual(templateYearCalendarText(CAL.A, 'en'))
  })
})

describe('hand-written writer JSON for A (no live model)', () => {
  it('passes with no problems and keeps the main path near 400 words', () => {
    const c = checkYearCalendarText(A_WRITER, CAL.A, 'en')
    expect(c.problems).toEqual([])
    const { text, fallbacks } = applyYearCalendarFallbacks(A_WRITER, CAL.A, 'en')
    expect(fallbacks).toEqual([])
    expect(text.headline).toBe('Saju and your stars agree most on *work*.')
    const main = yearCalendarMainSize(text, CAL.A, 'en')
    expect(main).toBeGreaterThan(250)
    expect(main).toBeLessThanOrEqual(400)
  })

  it('the stored signature name is always the engine’s (the writer’s own name is dropped, not counted as a failure)', () => {
    const t = clone(A_WRITER)
    t.signature.label = 'Iron and tide'
    const { text, fallbacks } = applyYearCalendarFallbacks(t, CAL.A, 'en')
    expect(text.signature.label).toBe(templateYearCalendarText(CAL.A, 'en').signature.label)
    expect(text.signature.line).toBe(A_WRITER.signature.line)
    expect(fallbacks).toEqual([])
  })

  it('every date in it is an engine date for its ref', () => {
    const cards = [
      ...A_WRITER.stretches.map((s) => [`stretches.${s.ref}.line`, JSON.stringify(s)] as const),
      ...A_WRITER.days.map((d) => [`days.${d.ref}.line`, JSON.stringify(d)] as const),
    ]
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    for (const [path, json] of cards) {
      const allowed = new Set(yearCalendarAllowed(CAL.A, path).dates)
      for (const m of json.matchAll(
        /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\b/g
      )) {
        const md = `${String(MON.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`
        expect([`2027-${md}`, `2028-${md}`].some((d) => allowed.has(d))).toBe(true)
      }
    }
  })
})

describe('field rules', () => {
  const check = (mut: (t: YearCalendarText) => void, cal = CAL.A) => {
    const t = clone(A_WRITER)
    mut(t)
    return checkYearCalendarText(t, cal, 'en')
  }
  const cv = (t: YearCalendarText, ref: string) => t.stretches.find((s) => s.ref === ref)!
  const day = (t: YearCalendarText, ref: string) => t.days.find((d) => d.ref === ref)!

  it('a date that is not an engine date for that ref', () => {
    // Jul 24 belongs to cv4, not cv1; Jan 1 belongs to nobody
    expect(
      kinds(
        check((t) => (cv(t, 'cv1').do = 'Circle Jul 24.')),
        'stretches.cv1.do'
      )
    ).toEqual(['date'])
    expect(
      kinds(
        check((t) => (t.sentences[0] = 'From Jan 1 the year begins.')),
        'sentences.0'
      )
    ).toEqual(['date'])
    // ...but Jul 24 is fine on cv4 and in July's month line
    expect(
      kinds(
        check((t) => (cv(t, 'cv4').line = 'It peaks Jul 24.')),
        'stretches.cv4.line'
      )
    ).toEqual([])
    expect(
      kinds(
        check((t) => (t.months['2027-07'].line = 'Jul 24 is the peak.')),
        'months.2027-07.line'
      )
    ).toEqual([])
    expect(
      kinds(
        check((t) => (t.months['2027-03'].line = 'Jul 24 is the peak.')),
        'months.2027-03.line'
      )
    ).toEqual(['date'])
  })

  it('clock times: Ipchun anywhere, the solar-return time only on the birthday card', () => {
    expect(
      kinds(
        check((t) => (day(t, 'kd01').line = 'It turns at 7:46 PM.')),
        'days.kd01.line'
      )
    ).toEqual([])
    expect(
      kinds(
        check((t) => (day(t, 'kd04').line = 'Look up at 2:17 PM.')),
        'days.kd04.line'
      )
    ).toEqual(['clock'])
    expect(
      kinds(
        check((t) => (day(t, 'kd06').line = 'Look up at 2:17 PM.')),
        'days.kd06.line'
      )
    ).toEqual([])
  })

  it('jargon in main text, allowed in why fields', () => {
    const line = 'Saturn trines your Ascendant here.'
    expect(
      kinds(
        check((t) => (cv(t, 'cv1').line = line)),
        'stretches.cv1.line'
      )
    ).toEqual(['jargon'])
    expect(
      kinds(
        check((t) => (cv(t, 'cv1').whySky = line)),
        'stretches.cv1.whySky'
      )
    ).toEqual([])
    expect(
      kinds(
        check((t) => (t.signature.line = 'You have 3 Fire and no Water.')),
        'signature.line'
      )
    ).toEqual(['jargon'])
    expect(
      kinds(
        check((t) => (cv(t, 'cv2').title = 'Your day pillar in spring')),
        'stretches.cv2.title'
      )
    ).toEqual(['jargon'])
  })

  it('"agree / same way / clear" only on clear refs; negation is fine', () => {
    expect(
      kinds(
        check((t) => (cv(t, 'cv2').line = 'Both point the same way on your people.')),
        'stretches.cv2.line'
      )
    ).toEqual(['agree'])
    expect(
      kinds(
        check((t) => (cv(t, 'cv2').line = "They don't point the same way on your people.")),
        'stretches.cv2.line'
      )
    ).toEqual([])
    expect(
      kinds(
        check((t) => (cv(t, 'cv4').line = 'Both point the same way on your work.')),
        'stretches.cv4.line'
      )
    ).toEqual([])
    // kd07 sits in the mixed cv2
    expect(
      kinds(
        check((t) => (day(t, 'kd07').line = 'A clear day for people.')),
        'days.kd07.line'
      )
    ).toEqual(['agree'])
  })

  it('headline: one area word in *emphasis*; "agree" only for an all-clear area', () => {
    expect(
      kinds(
        check((t) => (t.headline = 'Saju and your stars agree on *people*.')),
        'headline'
      )
    ).toEqual(['agree'])
    expect(
      kinds(
        check((t) => (t.headline = 'Saju and your stars meet on *people*.')),
        'headline'
      )
    ).toEqual([])
    expect(
      kinds(
        check((t) => (t.headline = 'Saju and your stars meet on people.')),
        'headline'
      )
    ).toEqual(['emphasis'])
    expect(
      kinds(
        check((t) => (t.headline = 'A *big* year for *work*.')),
        'headline'
      )
    ).toEqual(['emphasis'])
    expect(
      kinds(
        check((t) => (cv(t, 'cv1').line = 'Both point at *you*.')),
        'stretches.cv1.line'
      )
    ).toEqual(['markup'])
  })

  it('your call is never rest, a break, good or bad', () => {
    expect(
      kinds(
        check((t) => (t.yourCall!.line = 'A good time to rest and recharge.')),
        'yourCall.line'
      )
    ).toEqual(['rest'])
    expect(
      kinds(
        check((t) => (t.yourCall!.line = 'For the rest of the year, you set the pace.')),
        'yourCall.line'
      )
    ).toEqual([])
  })

  it('"do" and "try" start with an action', () => {
    expect(
      kinds(
        check((t) => (cv(t, 'cv1').do = 'Your work will be seen this month.')),
        'stretches.cv1.do'
      )
    ).toEqual(['action'])
    expect(
      kinds(
        check((t) => (t.months['2027-04'].try = 'Expect news from a friend.')),
        'months.2027-04.try'
      )
    ).toEqual(['action'])
  })

  it('no Chinese characters anywhere, no Korean in English, no markers', () => {
    expect(
      kinds(
        check((t) => (t.closing = 'The 丁未 year.')),
        'closing'
      )
    ).toEqual(['hanja'])
    expect(
      kinds(
        check((t) => (day(t, 'kd02').line = 'Seollal (설날).')),
        'days.kd02.line'
      )
    ).toEqual(['hangul'])
    expect(
      kinds(
        check((t) => (cv(t, 'cv1').whySky = 'Saturn meets your rising sign. See kd04.')),
        'stretches.cv1.whySky'
      )
    ).toEqual(['marker'])
  })

  it('no fear, guarantees, or money / health / legal advice', () => {
    expect(
      kinds(
        check((t) => (t.closing = 'Beware: a dangerous year.')),
        'closing'
      )
    ).toEqual(['fear'])
    expect(
      kinds(
        check((t) => (cv(t, 'cv4').do = 'Invest in stocks before Jul 24.')),
        'stretches.cv4.do'
      )
    ).toEqual(['advice'])
  })

  it('length caps: over the cap is a warning, 25% over is a problem', () => {
    const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ')
    const warn = check((t) => (cv(t, 'cv1').title = words(7)))
    expect(kinds(warn, 'stretches.cv1.title')).toEqual([])
    expect(warn.warnings).toContainEqual({ path: 'stretches.cv1.title', kind: 'length' })
    expect(
      kinds(
        check((t) => (cv(t, 'cv1').title = words(9))),
        'stretches.cv1.title'
      )
    ).toEqual(['length'])
  })

  it('shareLine carries no dates or numbers (the target year is fine)', () => {
    expect(
      kinds(
        check((t) => (t.shareLine = 'My year starts Feb 3.')),
        'shareLine'
      )
    ).toEqual(['birth'])
    expect(
      kinds(
        check((t) => (t.shareLine = 'Born 1994, still here.')),
        'shareLine'
      )
    ).toEqual(['birth'])
    expect(
      kinds(
        check((t) => (t.shareLine = 'My 2027, on one calendar.')),
        'shareLine'
      )
    ).toEqual([])
  })

  it('missing refs and bad chips', () => {
    const c = check((t) => {
      t.stretches = t.stretches.filter((s) => s.ref !== 'cv3')
      t.carry.chips = [{ label: 'Make', refs: ['cv9'] }]
    })
    expect(kinds(c, 'stretches.cv3.title')).toEqual(['missing'])
    expect(kinds(c, 'carry.chips')).toEqual(['chips'])
  })
})

describe('ref identity (text attached to the wrong ref)', () => {
  const FIELDS = ['title', 'line', 'whySaju', 'whySky'] as const
  const failedRefs = (c: ReturnType<typeof checkYearCalendarText>) =>
    [
      ...new Set(c.problems.filter((p) => p.kind === 'mismatch').map((p) => p.path.split('.')[1])),
    ].sort()

  it('two day cards swapped (kd04 ↔ kd10) → both cards fail as a whole and fall back', () => {
    const t = clone(A_WRITER)
    const i = t.days.findIndex((d) => d.ref === 'kd04')
    const j = t.days.findIndex((d) => d.ref === 'kd10')
    const [a, b] = [t.days[i], t.days[j]]
    t.days[i] = { ...b, ref: 'kd04' }
    t.days[j] = { ...a, ref: 'kd10' }
    const c = checkYearCalendarText(t, CAL.A, 'en')
    expect(failedRefs(c)).toEqual(['kd04', 'kd10'])
    for (const ref of ['kd04', 'kd10'])
      for (const f of FIELDS) expect(c.failedPaths).toContain(`days.${ref}.${f}`)
    // 다시 쓰기 판정에서는 카드 하나가 하나 — 8개 필드가 아니라 2.
    expect(c.failedPaths).toHaveLength(8)
    expect(c.failedUnits).toBe(2)
    const { text } = applyYearCalendarFallbacks(t, CAL.A, 'en', undefined, c)
    const tpl = templateYearCalendarText(CAL.A, 'en')
    // Feb 13 (top-3) no longer reads "Your work, in full view" over Saturn/rising-sign tags
    const kd04 = text.days.find((d) => d.ref === 'kd04')!
    expect(kd04).toEqual(tpl.days.find((d) => d.ref === 'kd04'))
    expect(kd04.title).not.toMatch(/work/i)
    expect(checkYearCalendarText(text, CAL.A, 'en').problems).toEqual([])
  })

  it('day texts shifted by one ref → the fixed-kind cards (new year, Lunar New Year) are caught', () => {
    const t = clone(A_WRITER)
    const texts = t.days.map(({ ref: _r, ...rest }) => rest)
    // 각 ref 가 바로 앞 ref 의 글을 받는다(첫 카드는 마지막 카드 = 해 끝의 글).
    t.days = t.days.map((d, i) => ({
      ref: d.ref,
      ...texts[(i - 1 + texts.length) % texts.length],
    }))
    const c = checkYearCalendarText(t, CAL.A, 'en')
    const bad = failedRefs(c)
    // Feb 3 "The Fire Goat year ends", Feb 6 "Your Korean new year", Feb 13 "Lunar New Year" …
    for (const ref of ['kd01', 'kd02', 'kd04', 'kd05', 'kd06', 'end']) expect(bad).toContain(ref)
    // 다시 쓰게 할 만큼 걸린다(RETRY_FAILED_FIELDS = 4, 카드 하나가 하나).
    expect(c.failedUnits).toBeGreaterThanOrEqual(4)
    const { text } = applyYearCalendarFallbacks(t, CAL.A, 'en', undefined, c)
    expect(text.days.find((d) => d.ref === 'kd01')!.title).toBe('Your Korean new year')
    expect(text.days.find((d) => d.ref === 'kd02')!.title).toBe('Lunar New Year')
    expect(text.days.find((d) => d.ref === 'kd04')!.title).not.toMatch(/lunar/i)
  })

  it('stretch texts swapped (cv4 ↔ cv5, both Jupiter) → caught by the touched point and the saju month', () => {
    const t = clone(A_WRITER)
    const i = t.stretches.findIndex((s) => s.ref === 'cv4')
    const j = t.stretches.findIndex((s) => s.ref === 'cv5')
    const [a, b] = [t.stretches[i], t.stretches[j]]
    t.stretches[i] = { ...b, ref: 'cv4' }
    t.stretches[j] = { ...a, ref: 'cv5' }
    const c = checkYearCalendarText(t, CAL.A, 'en')
    expect(failedRefs(c)).toEqual(['cv4', 'cv5'])
    expect(c.failedPaths).toContain('stretches.cv4.do')
  })

  it('a birthday title on an eclipse card, a wrong month animal, a wrong planet', () => {
    const t = clone(A_WRITER)
    t.days.find((d) => d.ref === 'kd11')!.title = 'Your birthday'
    t.days.find((d) => d.ref === 'kd07')!.whySaju = 'The Wood Rabbit month teams up with you.'
    t.stretches.find((s) => s.ref === 'cv1')!.whySky = 'Uranus sits on your Jupiter.'
    const c = checkYearCalendarText(t, CAL.A, 'en')
    expect(failedRefs(c)).toEqual(['cv1', 'kd07', 'kd11'])
  })

  it('the hand-written A and every template pass (no false alarms)', () => {
    expect(failedRefs(checkYearCalendarText(A_WRITER, CAL.A, 'en'))).toEqual([])
    for (const p of ['A', 'B', 'C'] as const)
      for (const lang of ['en', 'ko'] as const) {
        const t = templateYearCalendarText(CAL[p], lang)
        expect(failedRefs(checkYearCalendarText(t, CAL[p], lang))).toEqual([])
      }
  })

  it('duplicate carry chip labels are rejected, and the line built from them goes with them', () => {
    const t = clone(A_WRITER)
    t.carry.chips = [
      { label: 'Push & pull', refs: ['cv3'] },
      { label: 'Push & pull', refs: ['cv5'] },
    ]
    const c = checkYearCalendarText(t, CAL.A, 'en')
    expect(kinds(c, 'carry.chips')).toEqual(['chips'])
    expect(kinds(c, 'carry.line')).toEqual(['chips'])
    expect(c.failedUnits).toBe(1)
    // 템플릿 칩 옆에 글쓴이의 한 줄("Make it. Show it. Then tighten it.")이 남지 않는다.
    const { text } = applyYearCalendarFallbacks(t, CAL.A, 'en', undefined, c)
    expect(text.carry).toEqual(templateYearCalendarText(CAL.A, 'en').carry)
  })

  it('true mentions of nearby days and plain names for points are not a mismatch', () => {
    const t = clone(A_WRITER)
    const day = (r: string) => t.days.find((d) => d.ref === r)!
    // kd14 (Aug 19) is two days after the Aug 17 eclipse; kd04 is a week after Lunar New Year.
    day('kd14').line =
      'Two days after the eclipse, your tightening stretch peaks. Keep what still fits.'
    day('kd04').line =
      'A week after Lunar New Year, your first clear stretch peaks. Reread your one sentence.'
    day('kd10').whySky = "Jupiter's easy angle to the top of your birth chart is closest today."
    day('kd05').whySky =
      "Tonight's full moon passes through Earth's shadow, right across from your Mars."
    day('kd07').whySky = 'Neptune, the planet of dreams, sits on your planet of love around today.'
    day('kd06').title = 'Another trip around the Sun'
    day('end').title = 'The year turns'
    day('end').line = 'Ipchun comes round again in the early hours.'
    t.stretches.find((s) => s.ref === 'cv1')!.whySaju =
      'The first month of the saju year bonds with the character that stands for you.'
    t.yourCall!.whySaju = 'Saju is busy in all three, most often in your hour column.'
    expect(checkYearCalendarText(t, CAL.A, 'en').problems).toEqual([])
  })

  it('another day named in a title, or another month animal, is a mismatch with a reason', () => {
    const t = clone(A_WRITER)
    t.days.find((d) => d.ref === 'kd14')!.title = 'Two days after the eclipse'
    t.stretches.find((s) => s.ref === 'cv1')!.whySaju = 'The Wood Dragon month teams up with you.'
    const c = checkYearCalendarText(t, CAL.A, 'en')
    expect(failedRefs(c)).toEqual(['cv1', 'kd14'])
    const note = (path: string) => c.problems.find((p) => p.path === path)?.note
    expect(note('days.kd14.title')).toBe('the title names another day (eclipse)')
    expect(note('stretches.cv1.do')).toMatch(
      /whySaju names a saju month other than this stretch's \(Water Tiger\)/
    )
  })

  it('a stretch or peak-day title about another area is a mismatch (English titles)', () => {
    const t = clone(A_WRITER)
    // kd04 is the peak of the "you" stretch; cv1 is the "you" stretch.
    t.days.find((d) => d.ref === 'kd04')!.title = 'Your work, in full view'
    t.stretches.find((s) => s.ref === 'cv1')!.title = 'Soft focus on your people'
    const c = checkYearCalendarText(t, CAL.A, 'en')
    expect(failedRefs(c)).toEqual(['cv1', 'kd04'])
    expect(c.problems.find((p) => p.path === 'days.kd04.title')!.note).toBe(
      'the title is about work, but this day is about you'
    )
  })
})

describe('without a birth time (B): what the engine cannot see is not used as a reason', () => {
  const masked = (c: ReturnType<typeof checkYearCalendarText>) =>
    c.problems.filter((p) => p.kind === 'masked').map((p) => p.path)
  const edit = (t: YearCalendarText, lang: 'en' | 'ko') => {
    const ko = lang === 'ko'
    t.stretches[0].whySky += ko ? ' 7하우스도 밝혀요.' : ' It also lights up your 7th house.'
    t.stretches[1].whySaju += ko ? ' 시주에도 닿아요.' : ' It also touches your hour column.'
    t.signature.why = ko ? '상승궁은 천칭자리예요.' : 'Your rising sign is in Libra.'
    t.stretches[2].whySky += ko
      ? ' 출생 시각이 없어 상승궁은 몰라요.'
      : ' Without your birth time, your rising sign stays unknown.'
    t.days[0].whySky = ko
      ? '차트 꼭대기에 닿아요.'
      : 'It crosses the top of your chart, your career point.'
    return t
  }

  it('claims are masked in every field; a sentence that says it is unknown is fine', () => {
    for (const lang of ['en', 'ko'] as const) {
      const t = templateYearCalendarText(CAL.B, lang)
      expect(checkYearCalendarText(t, CAL.B, lang).problems).toEqual([])
      const c = checkYearCalendarText(edit(t, lang), CAL.B, lang)
      expect(masked(c).sort()).toEqual(
        [
          `days.${t.days[0].ref}.whySky`,
          'signature.why',
          `stretches.${t.stretches[0].ref}.whySky`,
          `stretches.${t.stretches[1].ref}.whySaju`,
        ].sort()
      )
    }
  })

  it('the same words are fine when the birth time is known (A)', () => {
    const t = edit(templateYearCalendarText(CAL.A, 'en'), 'en')
    expect(masked(checkYearCalendarText(t, CAL.A, 'en'))).toEqual([])
  })
})

describe('applyYearCalendarFallbacks', () => {
  it('replaces only the failing fields with the template, keeps the rest', () => {
    const t = clone(A_WRITER)
    t.stretches.find((s) => s.ref === 'cv2')!.line = 'Both point the same way on your people.'
    t.closing = 'The 丁未 year.'
    delete (t.months as Record<string, unknown>)['2027-05']
    const { text, fallbacks } = applyYearCalendarFallbacks(t, CAL.A, 'en')
    const tpl = templateYearCalendarText(CAL.A, 'en')
    expect(fallbacks.sort()).toEqual(
      ['closing', 'months.2027-05.line', 'months.2027-05.try', 'stretches.cv2.line'].sort()
    )
    expect(text.stretches.find((s) => s.ref === 'cv2')!.line).toBe(
      tpl.stretches.find((s) => s.ref === 'cv2')!.line
    )
    expect(text.closing).toBe(tpl.closing)
    expect(text.months['2027-05']).toEqual(tpl.months['2027-05'])
    expect(text.stretches.find((s) => s.ref === 'cv2')!.do).toBe(
      A_WRITER.stretches.find((s) => s.ref === 'cv2')!.do
    )
    expect(text.headline).toBe(A_WRITER.headline)
    // 결과는 다시 검사해도 깨끗하다
    expect(checkYearCalendarText(text, CAL.A, 'en').problems).toEqual([])
  })

  it('drops refs the engine does not have and keeps engine order', () => {
    const t = clone(A_WRITER)
    t.days = [...t.days].reverse()
    t.days.push({ ref: 'kd16', title: 'x', line: 'y', whySaju: 'z', whySky: 'w' })
    const c = checkYearCalendarText(t, CAL.A, 'en')
    expect(c.warnings.some((w) => w.kind === 'unknownRef')).toBe(true)
    const { text } = applyYearCalendarFallbacks(t, CAL.A, 'en', undefined, c)
    expect(text.days.map((d) => d.ref)).toEqual(CAL.A.days.map((d) => d.ref))
  })

  it('logs kinds and counts only', () => {
    const t = clone(A_WRITER)
    t.closing = 'Beware Feb 13.'
    const s = summarizeYearCalendarCheck(checkYearCalendarText(t, CAL.A, 'en'))
    expect(s).toEqual({ fear: 1, failedFields: 1 })
    expect(JSON.stringify(s)).not.toMatch(/Feb/)
  })
})
