/** Everything the parts of one sheet share, worked out once. */
import { buildCrossTimeline, type CrossTimeline } from '@/lib/destiny/yearReport/crossTimeline'
import type { ReportFacts, VersionFacts } from '../../facts'
import type { ReportContext } from '../../facts/context'
import { anglePlace, type EclipseFacts } from '../../facts/eclipses'
import { dayGap, inside } from '../../facts/dates'
import type { ExtraDay } from '../../facts/extraDays'
import { GROUP_OF, partnerGroupOf, type SajuMonth } from '../../facts/months'
import { HARD, type HeavyWeek } from '../../facts/heavy'
import { extraPicksOf, picksOf, type VersionPicks } from '../../facts/picks'
import { isLater } from '../../compose/reasons'
import type { Answer, Bi, Span } from '../../types'
import { ANIMAL, STEM, STEM_ELEMENT, type ElementId } from '../../words'
import type { AiVersion, SheetOptions } from '../types'
import { holidaysOf, type Holiday } from './holidays'
import { BRANCH_ELEMENT, lettersOf, type Letters } from './letters'
import { penOf, type Pen } from './pen'
import { NATAL } from './words'
import { missingOf, skyOf, skyWords, staysOf, type SignSpan, type Sky, type SkyWords } from './sky'

export interface Desk {
  f: ReportFacts
  c: ReportContext
  v: VersionFacts
  answer: Answer
  version: AiVersion
  /** Two people. */
  together: boolean
  /** Birth time and birth place are known: rising sign, hour letters, the twelve parts of the chart. */
  timed: boolean
  /** What we were not told when `timed` is false. */
  missing: Bi
  /** May have stopped working. */
  later: boolean
  pen: Pen
  letters: Letters
  sky: Sky
  words: SkyWords
  /** Mercury walks backward. */
  backward: Span[]
  picks: VersionPicks
  /** The meeting days, the first choice in front. */
  meet: VersionPicks['meet']
  extra: ExtraDay[]
  heavy: HeavyWeek[]
  /** "May 6 to May 12", with "around" when a missing birth time can move the week. */
  weekOf: (w: HeavyWeek) => string
  /** The eclipses of the year, with the touches that hold for this chart. */
  eclipses: EclipseFacts[]
  /** ", directly opposite your Saturn (...)" for the nearest touch, or nothing. */
  eclipseTouch: (e: EclipseFacts) => string
  eclipseName: (e: EclipseFacts) => string
  /** Which element helps this chart and which one weighs on it. */
  roles: CrossTimeline['signature']['saju']['roles']
  holidays: Holiday[]
  /** Saju months that reach into the year. */
  months: SajuMonth[]
  animal: (branch: string) => string
  stem: (stem: string) => string
  /** The stays of a planet in the parts of the chart during the year. */
  stays: (body: string) => Array<SignSpan & { house: number }>
  /** Upper and lower letter of the year stand for this group. */
  yearGroups: ReturnType<Letters['groupOfElement']>[]
  /** One of the two letters of the year stands for a partner. */
  partnerYear: { upper: boolean; lower: boolean }
  isPast: (last: string) => boolean
  /** " (already over)" */
  past: (last: string) => string
  /** "3 days before Thanksgiving" for the days around a day. */
  near: (date: string) => string[]
  elementOf: { year: ElementId; animal: ElementId }
}

export function deskOf(f: ReportFacts, { answer, lang }: SheetOptions): Desk {
  const c = f.context
  const version: AiVersion = answer === 'with' ? 'with' : 'single'
  const v = f.versions.find((x) => x.version === version)
  if (c.minor || !v) throw new Error('no sheet for a reader under 19')
  const timed = c.asc !== null
  const pen = penOf(lang, c.year)
  const { t, l } = pen
  const letters = lettersOf(c, timed, pen)
  const sky = skyOf(c, timed)
  const cross = buildCrossTimeline(c.facts)
  const picks = picksOf(f, v)
  const holidays = holidaysOf(c.year, lang)
  const { stem, branch } = c.facts.year
  const yearGroups = [GROUP_OF[letters.role(stem)], GROUP_OF[letters.lowerRole(branch)]]
  const partner = partnerGroupOf(c.sex)

  const near = (date: string): string[] =>
    holidays
      .filter((h) => !h.quiet && dayGap(h.date, date) <= 3)
      .map(({ date: on, name }) => {
        const gap = dayGap(on, date)
        if (!gap) return l(`it is ${name}`, `그날이 ${name}`)
        const before = on > date
        return l(
          `${gap} day${gap > 1 ? 's' : ''} ${before ? 'before' : 'after'} ${name}`,
          `${name} ${gap}일 ${before ? '전' : '뒤'}`
        )
      })

  return {
    f,
    c,
    v,
    answer,
    version,
    together: version === 'with',
    timed,
    missing: missingOf(c),
    later: isLater(f),
    pen,
    letters,
    sky,
    words: skyWords(sky, c, timed, pen),
    backward: cross.sky.background.mercuryRx
      .filter((r) => r.from <= c.span.to)
      .map(({ from, to }) => ({ from, to })),
    picks,
    meet: [...picks.meet].sort(
      (a, z) =>
        Number(z.day.date === picks.main?.day.date) - Number(a.day.date === picks.main?.day.date)
    ),
    extra: extraPicksOf(f, v),
    heavy: f.heavy?.weeks ?? [],
    weekOf: (w) => {
      const moves = sky.slow.some(
        ({ body, aspect, date, between }) =>
          body !== 'Jupiter' &&
          HARD.has(aspect) &&
          inside(date, w) &&
          !!between &&
          (between.from < w.from || between.to > w.to)
      )
      return moves ? l(`around ${pen.range(w)}`, `${pen.range(w)} 무렵`) : pen.range(w)
    },
    eclipses: f.eclipses.map((e) => ({
      ...e,
      touches: e.touches.filter((x) => !x.varies && sky.points.some((p) => p.name === x.point)),
    })),
    eclipseTouch: ({ touches: [first] }) =>
      first ? `, ${t(anglePlace(first.angle, NATAL[first.point]))}` : '',
    eclipseName: ({ type }) =>
      type === 'solar' ? l('solar eclipse', '일식') : l('lunar eclipse', '월식'),
    roles: cross.signature.saju.roles,
    holidays,
    months: f.months.filter((m) => m.to >= c.span.from && m.from <= c.span.to),
    animal: (x) => t(ANIMAL[x]),
    stem: (x) => t(STEM[x]),
    stays: (body) => staysOf(sky, body, c.span),
    yearGroups,
    partnerYear: { upper: yearGroups[0] === partner, lower: yearGroups[1] === partner },
    isPast: (last) => last < c.today,
    past: (last) => (last < c.today ? l(' (already over)', '(이미 지남)') : ''),
    near,
    elementOf: { year: STEM_ELEMENT[stem], animal: BRANCH_ELEMENT[branch] },
  }
}

/** The saju month a day lies in. */
export const monthAt = (d: Desk, date: string): SajuMonth | undefined =>
  d.months.find((m) => inside(date, m))
