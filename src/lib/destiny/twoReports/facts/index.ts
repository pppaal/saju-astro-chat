/** All facts of one report, calculated once. The texts in ../text read this and nothing else. */
import type { YearReportInput } from '@/lib/destiny/yearReport/facts'
import type { VersionId } from '../types'
import {
  returnsOf,
  touchyMonths,
  yearFacts,
  type ReturnFacts,
  type TouchyMonth,
  type YearFacts,
} from './around'
import { readContext, signIndex, type ReadOptions, type ReportContext } from './context'
import { peopleContacts } from './days'
import { monthOf } from './dates'
import { eclipsesOf, type EclipseFacts } from './eclipses'
import { heavyWeeks, slowMonths, type HeavyFacts, type SlowMonth } from './heavy'
import { moneyFacts, type MoneyFacts } from './money'
import { sajuMonths, type SajuMonth } from './months'
import { partnerFacts, type PartnerFacts } from './partner'
import { askMonths, yearPath, type PathStep } from './path'
import { meetingWindows, type MeetingWindow } from './windows'
import { workFacts, type WorkFacts } from './work'

export interface VersionFacts {
  version: VersionId
  /** The meeting days of this version, in order of time. Two people never get one in their touchy time. */
  windows: MeetingWindow[]
  /** Index of the window with the highest score. */
  bestWindow: number | null
  path: PathStep[]
  /** The months to go slow in this version. */
  slow: SlowMonth[]
}

export interface ReportFacts {
  context: ReportContext
  year: YearFacts
  partner: PartnerFacts | null
  months: SajuMonth[]
  touchy: TouchyMonth[]
  work: WorkFacts
  /** Null under 19. */
  money: MoneyFacts | null
  heavy: HeavyFacts | null
  slow: SlowMonth[]
  returns: ReturnFacts[]
  eclipses: EclipseFacts[]
  /** Ten minutes of birth time could change the face and the place. */
  timeEdge: boolean
  versions: VersionFacts[]
}

/** Two and a half degrees of the rising point are about ten minutes. */
const TEN_MINUTES = 2.5

function nearEdge(c: ReportContext): boolean {
  if (c.asc === null) return false
  const asc = c.asc
  return [TEN_MINUTES, -TEN_MINUTES].some((d) => signIndex(asc + d) !== signIndex(asc))
}

export async function readYear(input: YearReportInput, options: ReadOptions): Promise<ReportFacts> {
  const context = await readContext(input, options)
  return yearFactsOf(context)
}

/** Days of a month ('2027-03') that the site calendar calls "Take it easy". */
export type EasyDayLoader = (month: string) => Promise<ReadonlySet<string>>

/**
 * The same, and no day is called good that the site calendar calls "Take it easy". Only the months in
 * which the report names a day are asked for, usually three to five of them, until nothing changes.
 */
export async function readYearWithCalendar(
  input: YearReportInput,
  options: ReadOptions,
  easyDaysOf: EasyDayLoader
): Promise<ReportFacts> {
  const context = await readContext(input, options)
  const asked = new Set<string>()
  const easy = new Set(context.easyDays)
  for (;;) {
    const facts = yearFactsOf({ ...context, easyDays: easy })
    const open = [...new Set(namedDays(facts).map((d) => d.slice(0, 7)))].filter(
      (m) => !asked.has(m)
    )
    if (!open.length) return facts
    for (const days of await Promise.all(open.map(easyDaysOf))) days.forEach((d) => easy.add(d))
    open.forEach((m) => asked.add(m))
  }
}

/** Every single day the report names as a good one. */
export function namedDays(facts: ReportFacts): string[] {
  return facts.versions.flatMap((v) =>
    v.path.flatMap((s) =>
      s.rule === 'go' ? [s.day.date] : s.rule === 'less' && s.day ? [s.day.date] : []
    )
  )
}

const touchySlow = ({ from, to, stem, branch }: TouchyMonth): SlowMonth => ({
  from,
  to,
  stem,
  branch,
  areas: [{ area: 'day', how: 'clash', kinds: ['지지충'] }],
})

const bestOf = (windows: readonly MeetingWindow[]): number | null =>
  windows.reduce<number | null>(
    (top, w, i) => (top === null || w.score > windows[top].score ? i : top),
    null
  )

/** The same without the slow first step. For tests that change one thing in the context. */
export function yearFactsOf(c: ReportContext): ReportFacts {
  const months = sajuMonths(c)
  const contacts = c.minor ? [] : peopleContacts(c)
  const touchy = touchyMonths(c, months)
  const heavy = heavyWeeks(c)
  const weeks = heavy?.weeks ?? []
  const work = workFacts(c, months, weeks)
  const slow = slowMonths(c, months)
  const returns = returnsOf(c)

  const drafts = (c.minor ? (['young'] as const) : (['single', 'with'] as const)).map(
    (version: VersionId) => {
      const together = version === 'with'
      const avoid = [...weeks, ...(together ? touchy : [])]
      const windows = meetingWindows(c, months, contacts, { avoid })
      // The touchy month of two people is a month of its own on the path, before every other slow one.
      const own = together
        ? [
            ...touchy.map(touchySlow),
            ...slow.filter((s) => !touchy.some((t) => t.stem === s.stem && t.branch === s.branch)),
          ]
        : slow
      return { version, avoid, windows, slow: own }
    }
  )
  const meetings = drafts.flatMap((d) => d.windows.map((w) => monthOf(w.day.date)))
  const ask = askMonths(c, work.ask, new Set(meetings))

  return {
    context: c,
    year: yearFacts(c),
    partner: partnerFacts(c),
    months,
    touchy,
    work,
    money: moneyFacts(c, months, [...work.hold, ...weeks]),
    heavy,
    slow,
    returns,
    eclipses: eclipsesOf(c),
    timeEdge: nearEdge(c),
    versions: drafts.map(({ avoid, ...d }) => ({
      ...d,
      bestWindow: bestOf(d.windows),
      path: yearPath({
        c,
        months,
        contacts,
        windows: d.windows,
        ask,
        hold: work.hold,
        heavy,
        slow: d.slow,
        returns,
        avoid,
      }),
    })),
  }
}
