/**
 * POST /api/year-report with TWO_REPORTS and YEAR_AI on: an AI writes the report from our facts. Whatever
 * the AI does, the buyer is charged once and has a report, or has the credits back. Never both, and no
 * word of a draft leaves the server. The middleware, the route, the stream and the stored form are real;
 * the model, the sheet and the check are played here, they have their own tests.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type {
  AiReport,
  CheckResult,
  Fault,
  FaultCode,
  FactSheet,
  TextDay,
} from '@/lib/destiny/twoReports/ai/types'
import type { YearlyReport } from '@/lib/destiny/twoReports/types'
import TABLES from '../../../fixtures/twoReports/year-single-and-with.json'
import { resetWorld, world, type Row } from './moneyWorld'

vi.mock('@/lib/auth/session', () => ({ getServerSession: async () => world.session }))
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: async () => ({ allowed: true, headers: new Headers() }),
}))
vi.mock('@/lib/credits/creditService', async () => (await import('./moneyWorld')).credits)
vi.mock('@/lib/credits/refundOnce', async () => (await import('./moneyWorld')).refunds)
vi.mock('@/lib/api/idempotency', async () => (await import('./moneyWorld')).idempotency)
vi.mock('@/lib/destiny/yearReport/store', async () => (await import('./moneyWorld')).store)
const isOwner = vi.hoisted(() => vi.fn())
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: isOwner }))

const readFacts = vi.hoisted(() => vi.fn())
const writeTables = vi.hoisted(() => vi.fn())
vi.mock('@/app/2027/yearEasyDays', () => ({ yearEasyDays: () => async () => new Set() }))
vi.mock('@/lib/destiny/twoReports', async () => ({
  readYearWithCalendar: readFacts,
  buildYearlyReport: writeTables,
  ReportFactsError: (await import('@/lib/destiny/twoReports/facts/context')).ReportFactsError,
}))

const makeSheet = vi.hoisted(() => vi.fn())
const check = vi.hoisted(() => vi.fn())
vi.mock('@/lib/destiny/twoReports/ai/sheet', () => ({ factSheet: makeSheet }))
vi.mock('@/lib/destiny/twoReports/ai/check', () => ({ checkAnswer: check }))
vi.mock('@/lib/destiny/twoReports/ai/tableMonths', () => ({
  withTableMonths: (text: AiReport, months: readonly number[]) => ({
    ...text,
    months: {
      ...text.months,
      rows: text.months.rows.map((row) =>
        months.includes(row.month) ? { ...row, text: 'From the tables.' } : row
      ),
    },
  }),
}))

const model = vi.hoisted(() => ({ key: true, first: vi.fn(), second: vi.fn() }))
vi.mock('@/lib/llm/claude', async (original) => ({
  ...(await original<typeof import('@/lib/llm/claude')>()),
  isClaudeAvailable: () => model.key,
  callClaudeStream: model.first,
  callClaude: model.second,
}))
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: log }))

import { POST } from '@/app/api/year-report/route'
import { YEAR_REPORT_PRICE_CREDITS as PRICE } from '@/lib/destiny/yearReport/config'
import { parseYearReportContent } from '@/lib/destiny/yearReport/reportSchema'
import { settleStaleYearReports } from '@/lib/destiny/yearReport/service'
import { ClaudeApiError, ClaudeRefusalError, type CallClaudeOptions } from '@/lib/llm/claude'

// ── what the parts say ────────────────────────────────────────────────────────────────────────

const TODAY = '2026-12-28'
const facts = { context: { today: TODAY, minor: false } }
const day = (date: string, kind: TextDay['kind']): TextDay => ({
  date,
  to: null,
  month: Number(date.slice(5, 7)),
  tone: 'ask',
  kind,
  title: { en: 'Ask at work', ko: '일터에서 부탁' },
  note: { en: 'A weekday.', ko: '평일이에요.' },
})
const SHEET: FactSheet = {
  lang: 'en',
  version: 'single',
  text: 'THE SHEET',
  days: ['2027-03-11', '2027-04-14', '2027-06-02'],
  past: [],
  good: ['2027-03-11'],
  main: '2027-03-11',
  hard: [],
  timeKnown: true,
  extra: [day('2027-04-14', 'work'), day('2027-06-02', 'money')],
}
const DRAFT = 'A draft nobody may see.'
const BETTER = 'A better draft nobody may see.'
const textOf = (title: string): AiReport => ({
  title,
  opening: ['An opening.'],
  overview: { heading: 'Dates', lines: [{ when: 'April 14', text: 'Ask.' }] },
  parts: [{ heading: 'Work', paragraphs: ['A paragraph.'] }],
  months: {
    heading: 'Months',
    lead: [],
    rows: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, text: `${title} ${i + 1}` })),
  },
  after: [{ heading: 'What is sure', paragraphs: ['The dates.'] }],
})
const passed = (title: string): CheckResult => ({
  report: textOf(title),
  faults: [],
  months: [],
  named: ['2027-03-11', '2027-04-14'],
})
const fault = (code: FaultCode, month: number | null = null): Fault => ({
  code,
  month,
  detail: `${DRAFT} ${code}`,
})
const failed = (...faults: Fault[]): CheckResult => ({
  ...passed('Faulty'),
  faults,
  months: faults.every(({ month }) => month) ? faults.map(({ month }) => month as number) : [],
})
/** What the check says about each text. */
const verdicts = (first: CheckResult, second = passed('Second')) =>
  check.mockImplementation((text: string) => (text === DRAFT ? first : second))

type End = string | null | Error
/** The model writes the pieces, one after the other, and stops for this reason or breaks off. */
const writes = (pieces: string[], end: End = 'end_turn', wait: Promise<unknown> | null = null) =>
  model.first.mockImplementation(async (opts: CallClaudeOptions) => {
    const rest = [...pieces]
    return new ReadableStream<string>({
      async pull(controller) {
        await wait
        const next = rest.shift()
        if (next !== undefined) return controller.enqueue(next)
        if (end instanceof Error) return controller.error(end)
        opts.onStreamComplete?.({ stopReason: end })
        controller.close()
      },
    })
  })
const answers = (text: string, stopReason: string | null = 'end_turn') =>
  model.second.mockResolvedValue({ text, stopReason, usd: 0, model: 'm' })

// ── one buyer ─────────────────────────────────────────────────────────────────────────────────

const BIRTH = {
  birthDate: '1994-03-12',
  birthTime: '2:20 PM',
  birthTimeUnknown: false,
  gender: 'female',
  latitude: 41.8781,
  longitude: -87.6298,
  timezone: 'America/Chicago',
}
const START = PRICE * 4
const MINUTE = 60_000

const send = (key = 'key-1', birth = BIRTH, answer = 'single', signal?: AbortSignal) =>
  POST(
    new NextRequest('http://localhost/api/year-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-idempotency-key': key },
      body: JSON.stringify({ birth, userTimezone: 'America/New_York', answer }),
      ...(signal && { signal }),
    })
  )
/** The whole purchase as the browser sees it: every byte of the answer. */
async function buy(...args: Parameters<typeof send>) {
  const res = await send(...args)
  return { status: res.status, id: res.headers.get('x-year-report-id'), wire: await res.text() }
}
const row = (id = 'yr_1'): Row => world.rows.find((r) => r.id === id)!
const kept = (id = 'yr_1') => {
  const content = parseYearReportContent(row(id).content)
  if (content?.kind !== 'v4') throw new Error('no yearly report')
  return content
}
const logged = () => JSON.stringify([log.info, log.warn, log.error].map((l) => l.mock.calls))
const outcomes = () =>
  log.info.mock.calls.flatMap(([line, more]) =>
    line === '[year-report] written' ? [more.outcome] : []
  )

/** Paid once, and there is a report to read. */
function paidAndRead(id = 'yr_1') {
  expect(world.consumes).toEqual([PRICE])
  expect(world.refunds).toEqual([])
  expect(world.balance).toBe(START - PRICE)
  expect(row(id)).toMatchObject({ status: 'completed', chargedCredits: PRICE })
  expect(kept(id).report).toEqual(TABLES)
}
/** Paid once, nothing to read, and the credits are back. */
function paidBack(id = 'yr_1') {
  expect(world.consumes).toEqual([PRICE])
  expect(world.refunds).toEqual([`year-report:${id}`])
  expect(world.balance).toBe(START)
  expect(row(id)).toMatchObject({ status: 'failed', content: '' })
}
function tableReport(outcome: string) {
  paidAndRead()
  expect(kept()).not.toHaveProperty('ai')
  expect(row().content).toContain('{"v":4,')
  expect(outcomes()).toEqual([outcome])
}

beforeEach(() => {
  vi.stubEnv('YEAR_REPORT_2027', 'on')
  vi.stubEnv('TWO_REPORTS', 'on')
  vi.stubEnv('YEAR_AI', 'on')
  resetWorld(START)
  model.key = true
  isOwner.mockReset().mockResolvedValue(false)
  readFacts.mockReset().mockResolvedValue(facts)
  writeTables.mockReset().mockReturnValue(TABLES as unknown as YearlyReport)
  makeSheet.mockReset().mockReturnValue(SHEET)
  check.mockReset()
  model.first.mockReset()
  model.second.mockReset().mockRejectedValue(new Error('nobody asked for a second try'))
  Object.values(log).forEach((l) => l.mockClear())
  verdicts(passed('First'))
  writes(['A draft ', 'nobody may see.'])
})
afterEach(() => {
  // Neither the draft nor the sheet nor the birthday in any log.
  expect(logged()).not.toMatch(/nobody may see|THE SHEET|1994|Faulty|From the tables/)
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('the AI writes', () => {
  it('a good text: charged once, stored with the table report beside it', async () => {
    const { status, id, wire } = await buy()
    expect({ status, id, wire }).toEqual({
      status: 200,
      id: 'yr_1',
      wire: 'data: {"content":"","done":true}\n\n',
    })
    paidAndRead()
    expect(kept()).toMatchObject({
      answer: 'single',
      ai: { lang: 'en', version: 'single', text: textOf('First'), tableMonths: [] },
    })
    // Of the days only the longer text names, those it does name.
    expect(kept().ai?.days.map(({ date }) => date)).toEqual(['2027-04-14'])
    expect(model.second).not.toHaveBeenCalled()
    expect(outcomes()).toEqual(['ai_first_try'])
  })

  it('facts, table report and sheet are ready before the charge, the model is asked after it', async () => {
    const steps: string[] = []
    const step = (name: string) =>
      steps.push(`${name}: ${world.consumes.length ? 'paid' : 'not paid'}`)
    readFacts.mockImplementation(async () => (step('facts'), facts))
    writeTables.mockImplementation(() => (step('tables'), TABLES))
    makeSheet.mockImplementation(() => (step('sheet'), SHEET))
    const write = model.first.getMockImplementation()!
    model.first.mockImplementation((opts) => (step('model'), write(opts)))
    await buy()
    expect(steps).toEqual(['facts: not paid', 'tables: not paid', 'sheet: not paid', 'model: paid'])
  })

  it('the request holds the instruction and the sheet, and the version the buyer chose', async () => {
    await buy('key-1', BIRTH, 'with')
    expect(makeSheet).toHaveBeenCalledWith(facts, { answer: 'with', lang: 'en' })
    const [request] = model.first.mock.calls[0] as [CallClaudeOptions]
    expect(request).toMatchObject({
      feature: 'year.ai',
      userPrompt: 'THE SHEET',
      maxTokens: 16_000,
    })
    const asked = JSON.stringify(request)
    expect(asked).not.toMatch(/1994|14:20|2:20|Chicago|41\.8|87\.6|user-A|yr_1/)
  })

  it('faults, then a good text: one second try with the draft and the list, one charge', async () => {
    verdicts(failed(fault('date'), fault('word', 3)))
    answers(BETTER)
    expect((await buy()).wire).toBe('data: {"content":"","done":true}\n\n')
    paidAndRead()
    expect(kept().ai).toMatchObject({ text: textOf('Second'), tableMonths: [] })
    expect(model.second).toHaveBeenCalledTimes(1)
    const [again] = model.second.mock.calls[0]
    expect(again).toMatchObject({
      feature: 'year.ai',
      maxTokens: 16_000,
      priorTurns: [
        { role: 'user', content: 'THE SHEET' },
        { role: 'assistant', content: DRAFT },
      ],
    })
    expect(again.userPrompt).toContain(`${DRAFT} date`)
    expect(outcomes()).toEqual(['ai_second_try'])
  })

  it('faults twice, all of them inside months: those months come from the tables', async () => {
    verdicts(failed(fault('date', 3)), failed(fault('word', 5), fault('date', 7)))
    answers(BETTER)
    await buy()
    paidAndRead()
    expect(kept().ai?.tableMonths).toEqual([5, 7])
    expect(kept().ai?.text.months.rows[4].text).toBe('From the tables.')
    expect(kept().ai?.text.months.rows[2].text).toBe('Faulty 3')
    expect(outcomes()).toEqual(['ai_table_months'])
  })

  it('the second try is lost, the first one only had a month with a fault: the first one', async () => {
    verdicts(failed(fault('date', 3)))
    model.second.mockRejectedValue(new Error('no line'))
    await buy()
    paidAndRead()
    expect(kept().ai?.tableMonths).toEqual([3])
  })
})

describe('the AI does not get there: the table report, for the same one charge', () => {
  it('faults twice', async () => {
    verdicts(failed(fault('date')), failed(fault('goodDay')))
    answers(BETTER)
    expect((await buy()).status).toBe(200)
    tableReport('table_faults')
    expect(model.second).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['refuses', [], 'refusal', 'table_refused'],
    ['refuses after a few words', [DRAFT], 'refusal', 'table_refused'],
    ['is cut off', [DRAFT], 'max_tokens', 'table_cut_off'],
    ['only thinks until it is cut off', [], 'max_tokens', 'table_cut_off'],
  ] as Array<[string, string[], End, string]>)('it %s', async (_, pieces, end, outcome) => {
    writes(pieces, end)
    const { status, id, wire } = await buy()
    expect([status, id]).toEqual([200, 'yr_1'])
    expect(wire).toBe('data: {"content":"","done":true}\n\n')
    tableReport(outcome)
    expect(model.second).not.toHaveBeenCalled()
  })

  // The line broke or nothing was written: that says nothing about the text, so it is written once more.
  describe.each([
    ['writes nothing', [], 'end_turn'],
    ['writes blanks', ['  \n'], 'end_turn'],
    ['stops without saying why', [DRAFT], null],
    ['breaks off before the first word', [], new Error('no line')],
    ['breaks off in the middle', [DRAFT], new Error('overloaded_error')],
  ] as Array<[string, string[], End]>)('it %s', (_, pieces, end) => {
    beforeEach(() => writes(pieces, end))

    it('and writes it the second time: the same request as the first, one charge', async () => {
      answers(BETTER)
      expect((await buy()).wire).toBe('data: {"content":"","done":true}\n\n')
      paidAndRead()
      expect(kept().ai?.text.title).toBe('Second')
      expect(outcomes()).toEqual(['ai_second_try'])
      expect(model.second).toHaveBeenCalledTimes(1)
      const [first] = model.first.mock.calls[0]
      const [again] = model.second.mock.calls[0]
      expect(again).toMatchObject({
        feature: 'year.ai',
        systemPrompt: first.systemPrompt,
        userPrompt: 'THE SHEET',
        maxTokens: 16_000,
      })
      expect(again).not.toHaveProperty('priorTurns')
    })

    it('and again: the table report after two requests, and the browser hears of no error', async () => {
      expect((await buy()).wire).toBe('data: {"content":"","done":true}\n\n')
      tableReport('table_error')
      expect(model.second).toHaveBeenCalledTimes(1)
    })

    it('and the second text has faults: never a third request', async () => {
      verdicts(failed(fault('date')), failed(fault('goodDay')))
      answers(BETTER)
      await buy()
      tableReport('table_faults')
      expect(model.second).toHaveBeenCalledTimes(1)
    })
  })

  it('it breaks off, and the second text has a fault in one month: that month from the tables', async () => {
    writes([DRAFT], new Error('no line'))
    verdicts(failed(fault('date')), failed(fault('word', 5)))
    answers(BETTER)
    await buy()
    paidAndRead()
    expect(kept().ai?.tableMonths).toEqual([5])
    expect(outcomes()).toEqual(['ai_table_months'])
  })

  it('there is no answer at all: a plain answer instead of a stream', async () => {
    model.first.mockRejectedValue(new ClaudeApiError(529, `overloaded ${DRAFT}`))
    const { status, wire } = await buy()
    expect({ status, body: JSON.parse(wire) }).toEqual({
      status: 200,
      body: { reportId: 'yr_1', status: 'completed', charged: true },
    })
    tableReport('table_error')
    expect(log.info).toHaveBeenCalledWith(
      '[year-report] written',
      expect.objectContaining({ status: 529 })
    )
  })

  it('the check throws', async () => {
    check.mockImplementation(() => {
      throw new Error(`a hole in the check: ${DRAFT}`)
    })
    await buy()
    tableReport('table_error')
  })

  it.each([
    ['refused', new ClaudeRefusalError({ usd: 0, model: 'm', category: null }), 'table_refused'],
    ['lost', new Error('no line'), 'table_error'],
  ])('the second try is %s', async (_, error, outcome) => {
    verdicts(failed(fault('date')))
    model.second.mockRejectedValue(error)
    await buy()
    tableReport(outcome)
  })

  it.each([
    ['cut off', BETTER, 'max_tokens', 'table_cut_off'],
    ['empty', ' ', 'end_turn', 'table_empty'],
  ])('the second try is %s', async (_, text, end, outcome) => {
    verdicts(failed(fault('date')))
    answers(text, end)
    await buy()
    tableReport(outcome)
  })

  it('no key for the model: no error, no request', async () => {
    model.key = false
    const { status, wire } = await buy()
    expect({ status, body: JSON.parse(wire) }).toEqual({
      status: 200,
      body: { reportId: 'yr_1', status: 'completed', charged: true },
    })
    tableReport('table_unavailable')
    expect(model.first).not.toHaveBeenCalled()
  })

  it('the sheet cannot be made: found before the charge, and nobody is asked', async () => {
    makeSheet.mockImplementation(() => {
      throw new Error('a hole in the sheet')
    })
    await buy()
    tableReport('table_error')
    expect(model.first).not.toHaveBeenCalled()
  })

  it('the tables cannot be written: 500 before the charge', async () => {
    writeTables.mockImplementation(() => {
      throw new Error('a table has a hole')
    })
    expect((await buy()).status).toBe(500)
    expect(world.consumes).toEqual([])
    expect(world.rows).toEqual([])
    expect(world.claims.size).toBe(0)
  })
})

describe('time', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(`${TODAY}T12:00:00Z`) })
  })
  const minutes = (n: number) => vi.advanceTimersByTimeAsync(n * MINUTE)

  it('170 seconds without a word: the table report is there, and a late text changes nothing', async () => {
    let write!: () => void
    writes([DRAFT], 'end_turn', new Promise<void>((r) => (write = r)))
    const res = await send()
    await minutes(169 / 60)
    expect(row().status).toBe('generating')
    await minutes(1 / 60)
    tableReport('table_timeout')
    write()
    expect(await res.text()).not.toContain('nobody may see')
    tableReport('table_timeout')
    expect(check).not.toHaveBeenCalled()
  })

  it('not even the head of an answer for 170 seconds', async () => {
    let refuse!: (err: Error) => void
    model.first.mockReturnValue(new Promise((_, no) => (refuse = no)))
    const answer = send()
    await minutes(170 / 60)
    expect(row().status).toBe('completed')
    refuse(new Error('aborted'))
    const res = await answer
    expect({ status: res.status, body: await res.json() }).toEqual({
      status: 200,
      body: { reportId: 'yr_1', status: 'completed', charged: true },
    })
    tableReport('table_timeout')
  })

  it('after 170 seconds the writing is stopped: nobody pays for a text that is thrown away', async () => {
    const seen: AbortSignal[] = []
    model.first.mockImplementation(async ({ abortSignal }: CallClaudeOptions) => {
      seen.push(abortSignal!)
      return new ReadableStream<string>({
        start: (c) => abortSignal!.addEventListener('abort', () => c.error(new Error('aborted'))),
      })
    })
    const res = await send()
    await minutes(169 / 60)
    expect(seen[0].aborted).toBe(false)
    await minutes(1 / 60)
    expect(seen[0].aborted).toBe(true)
    expect(await res.text()).toMatch(/data: {"content":"","done":true}\n\n$/)
    tableReport('table_timeout')
    expect(model.second).not.toHaveBeenCalled()
  })

  it.each([
    ['the text arrives', 'end_turn'],
    ['the line breaks', new Error('no line')],
  ] as Array<[string, End]>)(
    'the table report is being stored when %s: the answer waits until it is stored',
    async (_, end) => {
      let write!: () => void
      writes(end instanceof Error ? [] : [DRAFT], end, new Promise<void>((r) => (write = r)))
      let ready!: () => void
      world.saveGate = new Promise<void>((r) => (ready = r))
      const res = await send()
      let ended = false
      const wire = res.text().then(() => (ended = true))
      await minutes(170 / 60)
      write()
      await minutes(0.1)
      expect(row().status).toBe('generating')
      expect(ended).toBe(false)
      ready()
      await wire
      tableReport('table_timeout')
    }
  )

  it.each([
    [99, 1],
    [101, 0],
  ])('the line breaks after %i seconds: %i more writing', async (seconds, times) => {
    let write!: () => void
    writes([DRAFT], new Error('no line'), new Promise<void>((r) => (write = r)))
    answers(BETTER)
    const res = await send()
    await minutes(seconds / 60)
    write()
    await res.text()
    paidAndRead()
    expect(model.second).toHaveBeenCalledTimes(times)
    expect(outcomes()).toEqual([times ? 'ai_second_try' : 'table_error'])
  })

  it('the second try gets what is left of the request, then the table report', async () => {
    verdicts(failed(fault('date')))
    let write!: () => void
    writes([DRAFT], 'end_turn', new Promise<void>((r) => (write = r)))
    model.second.mockImplementation(
      ({ abortSignal }: CallClaudeOptions) =>
        new Promise((_, no) => abortSignal!.addEventListener('abort', () => no(new Error('late'))))
    )
    const res = await send()
    await minutes(2.5)
    write()
    // 270 seconds in all: the rest of the 300 is for storing.
    await minutes(1.98)
    expect(row().status).toBe('generating')
    await minutes(0.03)
    await res.text()
    tableReport('table_timeout')
  })
})

describe('storing', () => {
  it('fails once: it is tried again', async () => {
    world.fault.markCompleted = 'once'
    await buy()
    paidAndRead()
    expect(kept().ai?.text.title).toBe('First')
  })

  it('fails twice: the credits go back once, and nothing is left to read', async () => {
    world.fault.markCompleted = 'always'
    expect((await buy()).status).toBe(200)
    paidBack()
    expect(row().failReason).toBe('persist_failed')
    expect(world.claims.size).toBe(0)
    // The count says what the buyer has, not what was written.
    expect(outcomes()).toEqual(['not_stored'])
  })

  it('fails twice after the AI gave nothing: the same', async () => {
    world.fault.markCompleted = 'always'
    writes([], new Error('no line'))
    await buy()
    paidBack()
  })

  it('fails twice before a stream began: 500, the credits go back once', async () => {
    world.fault.markCompleted = 'always'
    model.first.mockRejectedValue(new Error('no line'))
    expect((await buy()).status).toBe(500)
    paidBack()
  })

  it('the clean-up closed the attempt while the AI was writing: paid back once, no report', async () => {
    let write!: () => void
    writes([DRAFT], 'end_turn', new Promise<void>((r) => (write = r)))
    const res = await send()
    await settleStaleYearReports(new Date(Date.now() + 20 * MINUTE))
    write()
    await res.text()
    paidBack()
  })
})

describe('the buyer does something else meanwhile', () => {
  it('closes the page: the text is written, checked and stored', async () => {
    let write!: () => void
    writes([DRAFT], 'end_turn', new Promise<void>((r) => (write = r)))
    const tab = new AbortController()
    const res = await send('key-1', BIRTH, 'single', tab.signal)
    tab.abort()
    await res.body!.cancel()
    write()
    await vi.waitFor(() => expect(row().status).toBe('completed'))
    paidAndRead()
    expect(kept().ai?.text.title).toBe('First')
  })

  it('has a second tab, and sends the same key again: one charge, one text', async () => {
    let write!: () => void
    writes([DRAFT], 'end_turn', new Promise<void>((r) => (write = r)))
    const first = await send('tab-1')
    for (const key of ['tab-2', 'tab-1']) {
      const { wire } = await buy(key)
      expect(JSON.parse(wire)).toMatchObject({
        reportId: 'yr_1',
        status: 'generating',
        charged: false,
      })
    }
    write()
    await first.text()
    const { wire } = await buy('tab-1')
    expect(JSON.parse(wire)).toMatchObject({
      reportId: 'yr_1',
      status: 'completed',
      charged: false,
    })
    paidAndRead()
    expect(model.first).toHaveBeenCalledTimes(1)
  })

  it('presses in two tabs at the same moment', async () => {
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    readFacts.mockImplementation(async () => (await gate, facts))
    const tabs = [buy('tab-1'), buy('tab-2')]
    await vi.waitFor(() => expect(readFacts).toHaveBeenCalledTimes(2))
    open()
    await Promise.all(tabs)
    paidAndRead()
    expect(world.rows).toHaveLength(1)
    expect(model.first).toHaveBeenCalledTimes(1)
  })
})

describe('who is never sent to the AI', () => {
  it.each([
    ['18 years and 364 days today', '2007-12-29', { today: TODAY, minor: false }],
    ['under 19 on January 1', '2008-02-01', { today: '2027-03-01', minor: true }],
    ['no day of today', '1994-03-12', { today: '', minor: false }],
    ['no context at all', '1994-03-12', undefined],
  ])('%s', async (_, birthDate, context) => {
    readFacts.mockResolvedValue({ context })
    await buy('key-1', { ...BIRTH, birthDate })
    tableReport('table_under_age')
    expect(makeSheet).not.toHaveBeenCalled()
    expect(model.first).not.toHaveBeenCalled()
    expect(model.second).not.toHaveBeenCalled()
  })

  it('19 today: the AI writes', async () => {
    await buy('key-1', { ...BIRTH, birthDate: '2007-12-28' })
    expect(outcomes()).toEqual(['ai_first_try'])
  })
})

describe('the switch', () => {
  it.each([
    ['YEAR_AI off', { YEAR_AI: '' }],
    ['somebody else while it is the owner alone', { YEAR_AI: 'owner' }],
  ])('%s: the table report as before, and no line about an AI', async (_, env) => {
    Object.entries(env).forEach(([name, value]) => vi.stubEnv(name, value))
    const { wire } = await buy()
    expect(JSON.parse(wire)).toEqual({ reportId: 'yr_1', status: 'completed', charged: true })
    paidAndRead()
    expect(kept()).not.toHaveProperty('ai')
    expect(outcomes()).toEqual([])
    expect(model.first).not.toHaveBeenCalled()
    expect(readFacts.mock.calls[0]).toHaveLength(3)
  })

  it('the owner alone: the account decides, and when that cannot be read it is nobody', async () => {
    vi.stubEnv('YEAR_AI', 'owner')
    isOwner.mockResolvedValue(true)
    await buy()
    expect(isOwner).toHaveBeenCalledWith('user-A', undefined)
    expect(outcomes()).toEqual(['ai_first_try'])

    resetWorld(START)
    isOwner.mockRejectedValue(new Error('db down'))
    await buy()
    paidAndRead()
    expect(kept()).not.toHaveProperty('ai')
  })
})
