/**
 * @vitest-environment node
 *
 * The two people of the approved samples, fact by fact, and the walk through the site calendar.
 */
import { beforeAll, expect, it, vi } from 'vitest'
import easyDays from '../../../fixtures/twoReports/easy-days.json'
import type { ReportFacts } from '@/lib/destiny/twoReports'
import type { YearlyReport } from '@/lib/destiny/twoReports/types'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { readYear, readYearWithCalendar, buildYearlyReport } =
  await import('@/lib/destiny/twoReports')
const { faultsOf } = await import('./check')
const { A, B, LATER, NOW, YEAR, YOUNG } = await import('./people')

const short = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const span = (s: { from: string; to: string }) => `${short(s.from)}-${short(s.to)}`
const pathOf = (f: ReportFacts, i = 0) =>
  f.versions[i].path.map((s) => {
    if (s.rule === 'go') return `go ${short(s.day.date)}`
    if (s.rule === 'ask') return `ask ${span(s.ask)}`
    if (s.rule === 'wait') return `wait until ${short(s.hold.to)}`
    if (s.rule === 'less') return s.day ? `less ${short(s.day.date)}` : 'less'
    if (s.rule === 'back') return `back ${span(s.back)}`
    return s.rule
  })
const options = { year: YEAR, now: NOW }

describeRealEphemeris('A: Denver, 1994, with a birth time', () => {
  let f: ReportFacts
  let report: YearlyReport
  beforeAll(async () => {
    f = await readYear(A, { ...options, easyDays: new Set(easyDays.A) })
    report = buildYearlyReport(f)
  })

  it('has the twelve orders of the approved table', () => {
    expect(pathOf(f)).toEqual([
      'less 1/30',
      'wait until 3/4',
      'ask 3/26-4/3',
      'slow',
      'do',
      'wait until 7/6',
      'ask 7/7-7/26',
      'go 8/3',
      'go 9/21',
      'do',
      'do',
      'go 12/8',
    ])
  })

  it('draws the person of the sample', () => {
    expect(f.partner).toMatchObject({
      seat: '丑',
      place: 'h10',
      age: null,
      west: { sign: 'aries', ruler: 'Mars', house: 10 },
    })
  })

  it('has the year of the sample: the change of job, the hard weeks, the old friend, the past year', () => {
    expect(f.work.shape).toMatchObject({ verdict: 'move', careerFrom: '2027-08-19' })
    // Jupiter only makes an angle to the career point here, and that is no sign of a change.
    expect(f.work.shape.signs).toEqual(['yearJoinsWork', 'careerYear'])
    expect(f.heavy).toMatchObject({ body: 'Saturn' })
    expect(f.heavy?.weeks.map((w) => w.date)).toEqual(['2027-01-18', '2027-02-22'])
    expect(f.returns.map(span)).toEqual(['2/9-3/3'])
    expect(f.year).toMatchObject({ seat: 'clash', chapter: { date: '2027-08-19' } })
    expect(f.touchy.map(span)).toEqual(['7/7-8/6'])
  })

  it('says what the approved first screen says', () => {
    const { top, scene, share } = report.versions.single!
    expect([top.headline.en, top.headline.ko]).toEqual([
      'Look for this face on August 3.',
      '8월 3일, 이\u00a0얼굴을 찾아보세요.',
    ])
    expect(top.promise.en).toBe('A reading, not a promise.')
    expect(scene?.headline.en).toBe('One person stays to fold the chairs.')
    expect(scene?.say.en).toBe('“What’s the hardest part of your job?”')
    expect(scene?.more.map((m) => m.date)).toEqual(['2027-09-21', '2027-12-08'])
    expect(`${share?.line.en} ${share?.message.en}`).not.toMatch(/August|\d{1,2}(?:st|nd|rd|th)/)
  })
})

describeRealEphemeris('B: Phoenix, 1988, no birth time', () => {
  let f: ReportFacts
  let report: YearlyReport
  beforeAll(async () => {
    f = await readYear(B, { ...options, easyDays: new Set(easyDays.B) })
    report = buildYearlyReport(f)
  })

  it('has the twelve orders of the sample', () => {
    expect(pathOf(f)).toEqual([
      'ask 1/5-2/2',
      'do',
      'go 3/13',
      'wait until 5/4',
      'do',
      'go 6/13',
      'go 7/31',
      'ask 8/7-9/6',
      'do',
      'less 10/15',
      'do',
      'do',
    ])
  })

  it('names who introduces them, and neither a face nor a house', () => {
    expect(f.partner).toMatchObject({ seat: '戌', place: 'older', west: null })
    expect(f.heavy?.weeks.map(span)).toEqual(['6/15-6/21', '9/28-10/4'])
    const { top, sure } = report.versions.single!
    expect(top.art.kind).toBe('thing')
    expect(top.artNote?.en).toContain('birth time')
    expect(sure.groups.at(-1)?.items.map((x) => x.en)).toEqual([
      'The face and the work. Both need the time you were born.',
      'Two of the four signs of a change at work.',
    ])
  })
})

describeRealEphemeris('seventeen and sixty-one', () => {
  it('gives a seventeen-year-old one version and no meeting', async () => {
    const f = await readYear(YOUNG, options)
    const report = buildYearlyReport(f)
    expect(Object.keys(report.versions)).toEqual(['young'])
    expect(f.partner).toBeNull()
    expect(report.versions.young).toMatchObject({ scene: null, share: null, top: { button: null } })
  })

  it('gives the same report twice, and other words to somebody else', async () => {
    const [one, again, other] = await Promise.all([
      readYear(LATER, options),
      readYear(LATER, options),
      readYear(A, options),
    ])
    const text = JSON.stringify(buildYearlyReport(one))
    expect(JSON.stringify(buildYearlyReport(again))).toBe(text)
    expect(JSON.stringify(buildYearlyReport(other))).not.toBe(text)
  })
})

describeRealEphemeris('with the site calendar', () => {
  it('asks only for the months it names a day in, and never names a "Take it easy" day', async () => {
    const easy = new Set(easyDays.A)
    const asked: string[] = []
    const f = await readYearWithCalendar(A, options, async (month) => {
      asked.push(month)
      return new Set([...easy].filter((d) => d.startsWith(month)))
    })
    expect(pathOf(f)).toEqual(pathOf(await readYear(A, { ...options, easyDays: easy })))
    expect(new Set(asked).size).toBe(asked.length)
    expect(asked.length).toBeLessThan(12)
    for (const v of f.versions)
      for (const s of v.path) if (s.rule === 'go') expect(easy.has(s.day.date)).toBe(false)
  })

  it('stays whole when the calendar takes away every day but one in three', async () => {
    const f = await readYearWithCalendar(LATER, options, async (month) => {
      const days = Array.from({ length: 31 }, (_, i) => i + 1).filter((d) => d % 3 !== 0)
      return new Set(days.map((d) => `${month}-${String(d).padStart(2, '0')}`))
    })
    const report = buildYearlyReport(f)
    for (const v of Object.values(report.versions)) expect(faultsOf(report, v!)).toEqual([])
  })

  it('has a sentence for a year without one good day', async () => {
    const f = await readYearWithCalendar(LATER, options, async (month) => {
      const days = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'))
      return new Set(days.map((d) => `${month}-${d}`))
    })
    const report = buildYearlyReport(f)
    expect(f.versions.flatMap((v) => v.windows)).toEqual([])
    for (const v of Object.values(report.versions)) {
      expect(v!.scene).toBeNull()
      expect(faultsOf(report, v!)).toEqual([])
    }
    expect(report.versions.with!.top.button).toBeNull()
    expect(report.versions.with!.share).toBeNull()
  })
})
