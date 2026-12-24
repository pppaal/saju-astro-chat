/**
 * Two friends in one group chat compare what their reports say about them. Sixty made-up groups: one
 * visitor and four friends of about the same age. A sentence about one friend that stands word for
 * word in another friend's report counts as used twice.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
/** 240 reports, and a busy machine takes its time for that. */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
import { buildCoupleReport } from '@/lib/compatibility/coupleReport'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { DANA, dice, inputOf, LUIS, MAYA, OMAR, OPTIONS, person } from './people'

const VISITOR = 'Alma'
const FRIENDS = ['Bruno', 'Cleo', 'Dante', 'Edda'] as const
const GROUPS = 60
const DAY = 86_400_000

const sentencesAbout = (name: string, text: string) =>
  text
    .split(/(?<=[.?!]”?) /)
    .filter((sentence) => sentence.includes(name))
    .join(' ')

/** What a report says about the friend, part by part, as one line per part. */
function linesAbout(friend: string, report: CoupleReport): Record<string, string | undefined> {
  const place = report.people.findIndex(({ name }) => name === friend)
  const week = (topic: string) => report.week.find((one) => one.topic === topic)?.text.en
  const { argument, gives, notes } = report
  const starts = argument?.starts.text.en
  return {
    lead: report.lead.text.en,
    'who goes first': week('start'),
    phone: sentencesAbout(friend, week('texting') ?? ''),
    hours: sentencesAbout(friend, week('clocks') ?? '') || week('clocks'),
    says: argument?.turns.find(({ speaker }) => speaker === place)?.says.en,
    hears: argument?.turns.find(({ speaker }) => speaker !== place)?.hears.en,
    'starts it': starts?.split(' Or when ')[place] ?? starts,
    'ends it': argument?.ends.find(({ listener }) => listener === place)?.say.en,
    'when to talk': argument?.bestTime.text.en,
    gives: gives?.[place as 0 | 1].text.en,
    text: notes?.items.find(({ to }) => to === place)?.text.en,
  }
}

const count: Record<string, { lines: number; twice: number }> = {}

describeRealEphemeris('two friends of one visitor', () => {
  beforeAll(async () => {
    for (let group = 0; group < GROUPS; group += 1) {
      const next = dice(9000 + group)
      const start = Date.UTC(1980 + Math.floor(next() * 24), 0, 1)
      const born = () => new Date(start + next() * 3 * 365.25 * DAY).toISOString().slice(0, 10)
      const [visitor, ...friends] = [VISITOR, ...FRIENDS].map((name) => person(name, born()))
      /** Each part: the line without the names, and the friends it was said about. */
      const said: Record<string, Map<string, number>> = {}
      for (const friend of friends) {
        const report = await buildCoupleReport(inputOf('friends', [visitor, friend]), OPTIONS)
        for (const [part, line] of Object.entries(linesAbout(friend.name!, report))) {
          if (!line) continue
          const bare = line.replaceAll(VISITOR, 'A').replaceAll(friend.name!, 'N')
          const lines = (said[part] ??= new Map())
          lines.set(bare, (lines.get(bare) ?? 0) + 1)
        }
      }
      for (const [part, lines] of Object.entries(said)) {
        const all = (count[part] ??= { lines: 0, twice: 0 })
        for (const times of lines.values()) {
          all.lines += times
          if (times > 1) all.twice += times
        }
      }
    }
  })

  it('rarely reads the same sentence about two of them', () => {
    const parts = Object.values(count)
    const lines = parts.reduce((sum, part) => sum + part.lines, 0)
    const twice = parts.reduce((sum, part) => sum + part.twice, 0)
    expect(lines).toBeGreaterThan(2_000)
    expect(twice / lines).toBeLessThanOrEqual(0.1)
  })

  it('has no single part that sounds the same for everybody', () => {
    for (const [part, { lines, twice }] of Object.entries(count)) {
      expect({ part, often: twice / lines > 0.35 }).toEqual({ part, often: false })
    }
  })

  it('says the same about one person whoever the other one is', async () => {
    const reports = await Promise.all(
      [LUIS, MAYA, OMAR].map((other) =>
        buildCoupleReport(inputOf('friends', [DANA, other]), OPTIONS)
      )
    )
    const own = reports.map((report) => {
      const { says, phone } = linesAbout('Dana', report)
      const line = phone?.split(/(?<=[.?!]) /).find((one) => one.startsWith('Dana'))
      return { says, phone: line?.replace(/Luis|Maya|Omar/, 'the other one') }
    })
    expect(own[0].phone).toBeTruthy()
    expect(own).toEqual([own[0], own[0], own[0]])
  })
})
