/**
 * @vitest-environment node
 *
 * One purchase with nothing left out but the model and the days of the site calendar: the planets, the
 * facts, the tables, the sheet, the check and the stored form are the real ones. The writer played here
 * takes its days from the sheet, as the instruction asks the model to do.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { FactSheet } from '@/lib/destiny/twoReports/ai/types'
import { PEOPLE, textOf } from '../../../lib/destiny/twoReports/ai/texts'
import { resetWorld, world } from './moneyWorld'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
vi.mock('@/lib/auth/session', () => ({ getServerSession: async () => world.session }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: async () => false }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/credits/creditService', async () => (await import('./moneyWorld')).credits)
vi.mock('@/lib/credits/refundOnce', async () => (await import('./moneyWorld')).refunds)
vi.mock('@/lib/api/idempotency', async () => (await import('./moneyWorld')).idempotency)
vi.mock('@/lib/destiny/yearReport/store', async () => (await import('./moneyWorld')).store)
// A whole year of the site calendar takes seconds, and it has its own test.
vi.mock('@/app/2027/yearEasyDays', () => ({ yearEasyDays: () => async () => new Set() }))

const spied = vi.hoisted(() => ({ sheet: null as unknown }))
vi.mock('@/lib/destiny/twoReports/ai/sheet', async (original) => {
  const { factSheet } = await original<typeof import('@/lib/destiny/twoReports/ai/sheet')>()
  return {
    factSheet: (...args: Parameters<typeof factSheet>) => (spied.sheet = factSheet(...args)),
  }
})
const model = vi.hoisted(() => ({ first: vi.fn(), second: vi.fn() }))
vi.mock('@/lib/llm/claude', async (original) => ({
  ...(await original<typeof import('@/lib/llm/claude')>()),
  isClaudeAvailable: () => true,
  callClaudeStream: model.first,
  callClaude: model.second,
}))

import { POST } from '@/app/api/year-report/route'
import { calendarEvents } from '@/lib/destiny/twoReports/calendarFile'
import { YEAR_REPORT_PRICE_CREDITS as PRICE } from '@/lib/destiny/yearReport/config'
import { parseYearReportContent } from '@/lib/destiny/yearReport/reportSchema'

const MONTHS =
  'January February March April May June July August September October November December'.split(' ')
const inWords = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8))}`
const sheet = () => spied.sheet as FactSheet

/** Sentences without a day, from the example texts. */
const plainSentences = () => [
  ...new Set(
    PEOPLE.slice(0, 4)
      .flatMap((person) => [textOf(person), textOf(person, 'general')])
      .flatMap((text) => text.split('\n'))
      .filter((line) => /^[A-Z]/.test(line) && !line.includes('*'))
      .flatMap((line) => line.split(/(?<=[a-z]\.) (?=[A-Z])/))
      .filter(
        (s) =>
          s.length > 50 &&
          !/\d|["“”]|day\b|house|rising/i.test(s) &&
          !MONTHS.some((month) => s.includes(month))
      )
  ),
]

/** A whole text in the form of the instruction, with every heavy week and the days of the sheet. */
function write({ extra, hard, main }: FactSheet, wrongIn: number | null = null): string {
  const rest = plainSentences()
  const some = (n: number) => rest.splice(0, n).join(' ')
  const row = (name: string, i: number) =>
    `**${name}** ${some(1)}${i + 1 === wrongIn ? ` Go out on ${name} 31 and ${name} 30.` : ''}`
  return [
    '# The year you say it first',
    some(2),
    '## The days to remember',
    `**${inWords(main!)}:** your best day for love`,
    '## The story',
    some(17),
    '## The heavy weeks',
    `${hard.map(({ from }) => `Go slowly from ${inWords(from)}.`).join(' ')} ${some(17)}`,
    '## Work and money',
    `${extra.map(({ date }) => `Think of ${inWords(date)}.`).join(' ')} ${some(17)}`,
    '## Month by month',
    ...MONTHS.map(row),
    '## What is sure and what is not',
    some(17),
  ].join('\n\n')
}

const buy = async () => {
  const res = await POST(
    new NextRequest('http://localhost/api/year-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'key-1' },
      body: JSON.stringify({
        birth: {
          birthDate: '1994-03-12',
          birthTime: '2:20 PM',
          birthTimeUnknown: false,
          gender: 'female',
          latitude: 41.8781,
          longitude: -87.6298,
          timezone: 'America/Chicago',
        },
        userTimezone: 'America/New_York',
        answer: 'single',
      }),
    })
  )
  return { status: res.status, wire: await res.text() }
}
const kept = () => {
  const content = parseYearReportContent(world.rows[0].content)
  if (content?.kind !== 'v4') throw new Error('no yearly report')
  return content
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-28T15:00:00Z'), toFake: ['Date'] })
  vi.stubEnv('YEAR_REPORT_2027', 'on')
  vi.stubEnv('TWO_REPORTS', 'on')
  vi.stubEnv('YEAR_AI', 'on')
  resetWorld(PRICE)
  model.first.mockReset()
  model.second.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

const streams = (wrongIn: number | null) =>
  model.first.mockImplementation(async (opts) => {
    opts.onStreamComplete?.({ stopReason: 'end_turn' })
    return new ReadableStream<string>({
      start(controller) {
        controller.enqueue(write(sheet(), wrongIn))
        controller.close()
      },
    })
  })

describe('a whole purchase', { timeout: 60_000 }, () => {
  it('the text is stored with its days, and the request says nothing about who it is', async () => {
    streams(null)
    expect(await buy()).toEqual({ status: 200, wire: 'data: {"content":"","done":true}\n\n' })
    expect(model.second.mock.calls).toEqual([])
    expect([world.consumes, world.refunds, world.rows[0].status]).toEqual([
      [PRICE],
      [],
      'completed',
    ])

    const { report, ai } = kept()
    expect(ai).toMatchObject({ lang: 'en', version: 'single', tableMonths: [] })
    expect(ai?.text.title).toBe('The year you say it first')
    expect(ai?.days).toEqual(sheet().extra)
    expect(sheet().extra.length).toBeGreaterThan(0)
    // Each of them is in the calendar file, once.
    const files = calendarEvents('yr_1', report.versions.single!, 'en', ai!.days).map((e) => e.file)
    for (const { date } of ai!.days)
      expect(files.filter((file) => file?.includes(date))).toHaveLength(1)

    const [{ systemPrompt, userPrompt }] = model.first.mock.calls[0]
    expect(userPrompt).toBe(sheet().text)
    expect(`${systemPrompt}\n${userPrompt}`).not.toMatch(
      /1994|March 12|14:20|2:20|Chicago|Illinois|41\.8|87\.6|America\/|user-A|yr_1/
    )
  })

  it('a day in May that is not on the sheet, twice: May comes from the tables', async () => {
    streams(5)
    model.second.mockImplementation(async () => ({
      text: write(sheet(), 5),
      stopReason: 'end_turn',
      usd: 0,
      model: 'm',
    }))
    expect((await buy()).status).toBe(200)
    expect([world.consumes, world.refunds]).toEqual([[PRICE], []])
    const [{ userPrompt }] = model.second.mock.calls[0]
    expect(userPrompt).toMatch(/May 3[01]/)

    const { report, ai } = kept()
    const { order, detail } = report.versions.single!.months.rows[4]
    expect(ai?.tableMonths).toEqual([5])
    expect(ai?.text.months.rows[4].text).toBe(`${order.en} ${detail.en}`)
    expect(JSON.stringify(ai?.text)).not.toMatch(/May 3[01]/)
  })
})
