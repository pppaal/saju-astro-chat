/** All facts of one report, calculated once. The texts in ../text read this and nothing else. */
import type { YearReportInput } from '@/lib/destiny/yearReport/facts'
import type { VersionId } from '../types'
import {
  pastYear,
  returnsOf,
  touchyMonths,
  yearFacts,
  type PastYear,
  type ReturnFacts,
  type TouchyMonth,
  type YearFacts,
} from './around'
import { readContext, signIndex, type ReadOptions, type ReportContext } from './context'
import { peopleContacts, type GoodDay } from './days'
import { overlapDays } from './dates'
import { heavyStretch, slowMonths, type HeavyFacts, type SlowMonth } from './heavy'
import { sajuMonths, type SajuMonth } from './months'
import { partnerFacts, type PartnerFacts } from './partner'
import { yearPath, type PathStep } from './path'
import { meetingWindows, type MeetingWindow } from './windows'
import { workFacts, type WorkFacts } from './work'

export interface VersionFacts {
  version: VersionId
  /** Index of the window and its day, for the scene and the other dates, in order of time. */
  dates: Array<{ window: number; day: GoodDay }>
  path: PathStep[]
  /** The months to go slow in this version. */
  slow: SlowMonth[]
}

export interface ReportFacts {
  context: ReportContext
  year: YearFacts
  past: PastYear | null
  partner: PartnerFacts | null
  months: SajuMonth[]
  windows: MeetingWindow[]
  /** Index of the window with the highest score. */
  bestWindow: number | null
  touchy: TouchyMonth[]
  work: WorkFacts
  heavy: HeavyFacts | null
  slow: SlowMonth[]
  returns: ReturnFacts[]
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

/** The same without the slow first step. For tests that change one thing in the context. */
export function yearFactsOf(c: ReportContext): ReportFacts {
  const months = sajuMonths(c)
  const contacts = c.minor ? [] : peopleContacts(c)
  const windows = meetingWindows(c, months, contacts)
  const touchy = touchyMonths(c, months)
  const work = workFacts(c, months)
  const heavy = heavyStretch(c)
  const slow = slowMonths(c, months)

  const versionFacts = (version: VersionId): VersionFacts => {
    // With a partner, a night out is not planned inside the touchy month: the next best day counts.
    const calm = (d: GoodDay) =>
      version !== 'with' || !touchy.some((t) => overlapDays(t, { from: d.date, to: d.date }) > 0)
    // The touchy month of two people is a month of its own on the path, before every other slow one.
    const own =
      version === 'with'
        ? [
            ...touchy.map(touchySlow),
            ...slow.filter((s) => !touchy.some((t) => t.stem === s.stem && t.branch === s.branch)),
          ]
        : slow
    const picks = windows.map((w) => w.days.find(calm) ?? null)
    const path = yearPath({
      c,
      months,
      contacts,
      windows,
      picks,
      ask: work.ask,
      hold: work.hold,
      heavy,
      slow: own,
    })
    const dates = path.flatMap((s) => (s.rule === 'go' ? [{ window: s.window, day: s.day }] : []))
    return { version, dates, path, slow: own }
  }

  const best = windows.reduce<number | null>(
    (top, w, i) => (top === null || w.score > windows[top].score ? i : top),
    null
  )
  return {
    context: c,
    year: yearFacts(c),
    past: pastYear(c),
    partner: partnerFacts(c),
    months,
    windows,
    bestWindow: best,
    touchy,
    work,
    heavy,
    slow,
    returns: returnsOf(c),
    timeEdge: nearEdge(c),
    versions: (c.minor ? (['young'] as const) : (['single', 'with'] as const)).map(versionFacts),
  }
}
