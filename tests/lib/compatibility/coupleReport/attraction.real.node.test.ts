/**
 * No line about attraction ever reaches friends, family or anybody under 18, whatever was tapped on
 * the form. Every table that speaks of it is laid over every finished report.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
import { buildCoupleReport } from '@/lib/compatibility/coupleReport'
import {
  EASY_SCENES,
  EASY_TITLE,
  PULL_BY_MARS,
  PULL_SCENES,
  PULL_TITLE,
  WHY_ATTRACTION,
  WORK_TITLE,
} from '@/lib/compatibility/coupleReport/text/easy'
import type { Row } from '@/lib/compatibility/coupleReport/text/fill'
import { NOTES } from '@/lib/compatibility/coupleReport/text/notes'
import { GETS, KEEPS } from '@/lib/compatibility/coupleReport/text/pull'
import type { CoupleKind, CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { faultsInWords, notForTheYoung } from './checks'
import { inputOf, OPTIONS, randomPair, type Ages } from './people'
import { allOf } from './texts'

const reports: CoupleReport[] = []
const adults: CoupleReport[] = []

beforeAll(async () => {
  const make = async (kind: CoupleKind, ages: Ages, i: number) =>
    buildCoupleReport(inputOf(kind, randomPair(i, { ages })), OPTIONS)
  for (let i = 0; i < 120; i++) {
    reports.push(await make('friends', 'adults', i))
    if (i < 60) reports.push(await make('friends', 'mixed', i))
    // Two children who tapped "Dating", "Married" or "A crush" read the version for friends, too.
    reports.push(
      await make((['dating', 'married', 'crush', 'friends'] as const)[i % 4], 'minors', i)
    )
    if (i < 40) adults.push(await make('dating', 'adults', i))
  }
})

const isRow = (value: unknown): value is Row =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((one) => typeof one === 'string') &&
  /[가-힣]/.test(value[1])

/** Every pair of sentences somewhere inside a table. */
function rowsOf(value: unknown): Row[] {
  if (isRow(value)) return [value]
  return value && typeof value === 'object' ? Object.values(value).flatMap(rowsOf) : []
}
const NOT_FOR_THEM: Row[] = [
  ...rowsOf(GETS),
  ...Object.values(KEEPS).flatMap(({ scenes }) =>
    scenes.flatMap(({ line, note, noteMarried }) => rowsOf([line, note, noteMarried]))
  ),
  ...rowsOf([PULL_TITLE, PULL_BY_MARS, PULL_SCENES, WHY_ATTRACTION]),
  ...rowsOf(EASY_SCENES.Venus),
  EASY_TITLE.Venus,
  WORK_TITLE.Venus,
  // A text to send that has a row of its own for friends or children.
  ...Object.values(NOTES).flatMap((notes) =>
    notes.flatMap(({ couple, married, friends }) => rowsOf([married, friends && couple]))
  ),
]
const asPattern = (text: string) =>
  new RegExp(text.replace(/[.*+?^$()[\]\\]/g, '\\$&').replace(/\{[^}]*\}/g, '.+?'))
const PATTERNS = NOT_FOR_THEM.map(([en, ko]) => ({
  en: asPattern(en),
  ko: asPattern(ko),
  text: en,
}))

const foundIn = (report: CoupleReport) => {
  const texts = allOf(report).map(({ text }) => text)
  return PATTERNS.filter(({ en, ko }) =>
    texts.some((text) => en.test(text.en) || ko.test(text.ko))
  ).map(({ text }) => text)
}

describeRealEphemeris('attraction', () => {
  it('has no part, no line and no text to send for friends, family and under 18', () => {
    expect(reports).toHaveLength(300)
    for (const report of reports) {
      expect(report).toMatchObject({ kind: 'friends', form: 'friends', pulls: null })
      expect(JSON.stringify(report.inShort)).not.toMatch(
        /Venus|affection|flirt|애정|금성|끌림|마음 표현/
      )
      expect(report.inShort?.pull ?? null).toBeNull()
      expect(foundIn(report)).toEqual([])
      expect(faultsInWords(report)).toEqual([])
      if (report.under18) expect(notForTheYoung(report)).toEqual([])
    }
  })

  it('is found by this test where it belongs', () => {
    for (const report of adults) expect(foundIn(report).length).toBeGreaterThan(3)
  })
})
