/**
 * Without a birth time a report may only say what is true at every hour of that day. So the birth
 * is read again at several hours, and each time everything the report said has to be there.
 */
import { givesOf } from '@/lib/compatibility/coupleReport/facts/gives'
import { rareFacts } from '@/lib/compatibility/coupleReport/facts/rare'
import type { CoupleReport, CoupleReportInput } from '@/lib/compatibility/coupleReport/types'
import { readCouple } from '@/lib/compatibility/coupleReport/write/couple'
import { untrueReasons } from './checks'
import { OPTIONS } from './people'
import { allOf } from './texts'

const HOURS = ['00:02', '03:30', '07:00', '12:00', '16:30', '20:00', '23:57']

/** Rows and facts that come from the letters of the hour, or from all eight letters together. */
const NEEDS_THE_HOUR =
  /week\.money|gives\.helpful|gives\.lack-(wood|metal)|most-helpful-each|helpful-day-each|\.missing-each|week\.family/

const idsOf = ({ lead, alsoRare, week, gives }: CoupleReport) =>
  [lead, ...alsoRare, ...week, ...(gives ?? [])].map(({ id }) => id)

/** The same birth with a time for everybody who left it out. */
const atHour = (input: CoupleReportInput, birthTime: string): CoupleReportInput => ({
  ...input,
  people: [
    { ...input.people[0], birthTime: input.people[0].birthTime ?? birthTime },
    { ...input.people[1], birthTime: input.people[1].birthTime ?? birthTime },
  ],
})

export function notTrueAllDay(input: CoupleReportInput, report: CoupleReport): string[] {
  const faults = idsOf(report).filter((id) => NEEDS_THE_HOUR.test(id) && !/week\.family/.test(id))
  const meetings = [report.lead, ...report.alsoRare].flatMap(
    ({ id }) => /^(?:lead|also)\.(\w+-\w+\.(?:same|easy))\.\d+$/.exec(id)?.[1] ?? []
  )
  for (const hour of HOURS) {
    const couple = readCouple(atHour(input, hour), OPTIONS)
    const [a, b] = couple.people
    const facts = new Set<string>(rareFacts(a, b).map(({ id }) => id))
    faults.push(
      ...meetings.filter((id) => !facts.has(id)).map((id) => `${id} is not there at ${hour}`)
    )
    const given = new Set(
      [...givesOf(a, b), ...givesOf(b, a)].map((give) => (give.kind === 'meeting' ? give.pair : ''))
    )
    for (const { id } of report.gives ?? []) {
      const pair = /^gives\.(\w+>\w+)\./.exec(id)?.[1]
      if (pair && !given.has(pair)) faults.push(`${id} is not there at ${hour}`)
    }
    // Close to midnight the day of saju may be the next one. Then the report has to say so.
    const wrong = untrueReasons(couple, allOf(report))
    const aboutTheDay = /^(the \w+ of the day|animal|hours) \|/
    faults.push(
      ...wrong
        .filter((fault) => !aboutTheDay.test(fault) || !report.basis.dayNote)
        .map((fault) => `at ${hour}: ${fault}`)
    )
  }
  return faults
}
