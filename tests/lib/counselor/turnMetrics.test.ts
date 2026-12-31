// The numbers-only line about a counselor turn (COUNSELOR_METRICS): off by default, one line per turn when on,
// and no place in it for a word of the conversation.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logger } from '@/lib/logger'
import { resolveLlmPolicy } from '@/lib/config/llm-policy'
import { startTurnMeter, TURN_METRICS_MESSAGE } from '@/lib/counselor/turnMetrics'

const ON = { COUNSELOR_METRICS: 'on' }
const MODEL = resolveLlmPolicy('counselor.realtime').model
const USAGE = {
  requestedModel: MODEL,
  servedModel: MODEL,
  fallback: false,
  complete: true,
  usage: {
    inputTokens: 100,
    outputTokens: 2000,
    cacheReadTokens: 0,
    cacheWriteTokens: 30000,
    usd: 0.2804,
  },
}

const lines: unknown[][] = []
beforeEach(() => {
  lines.length = 0
  vi.spyOn(logger, 'info').mockImplementation((...a: unknown[]) => void lines.push(a))
})
afterEach(() => vi.restoreAllMocks())

/** A clock that only moves when the test says so. */
function handClock() {
  let at = 1000
  return { now: () => at, pass: (ms: number) => (at += ms) }
}

describe('the switch', () => {
  it.each([undefined, '', 'off', 'true', '1', 'yes'])('%s: nothing is measured', (value) => {
    expect(startTurnMeter('destiny', { COUNSELOR_METRICS: value })).toBeNull()
    expect(lines).toEqual([])
  })

  it.each(['on', ' ON '])('%s: a meter', (value) => {
    expect(startTurnMeter('destiny', { COUNSELOR_METRICS: value })).not.toBeNull()
  })
})

describe('one turn', () => {
  it('counts calls, tokens, times and letters', () => {
    const clock = handClock()
    const meter = startTurnMeter('couple', { ...ON, COUNSELOR_VARIANT: 'e1' }, clock.now)!
    meter.turn('en')
    const chartReady = meter.chart()
    clock.pass(300)
    chartReady()
    meter.missing(2)
    clock.pass(100)
    const { observer, onFirstText, onSettled } = meter.stream
    observer.onRequest('first', MODEL)
    observer.onRequest('retry', MODEL)
    clock.pass(5000)
    onFirstText()
    observer.onFinished({
      ...USAGE,
      usage: { ...USAGE.usage, thinkingTokens: 900 },
    })
    observer.onRequest('continuation', MODEL)
    clock.pass(20000)
    observer.onFinished({ ...USAGE, fallback: true, servedModel: 'claude-something-new' })
    onSettled({ text: 'Twelve chars||FOLLOWUP||["a?","b?"]', end: 'complete' })

    expect(lines).toEqual([
      [
        TURN_METRICS_MESSAGE,
        {
          kind: 'couple',
          variant: 'e1',
          lang: 'en',
          outcome: 'answered',
          requestedModel: MODEL,
          servedModel: 'other',
          fallback: 1,
          inputTokens: 200,
          outputTokens: 4000,
          cacheReadTokens: 0,
          cacheWriteTokens: 60000,
          thinkingTokens: 900,
          usdMicro: 560800,
          calls: 3,
          retries: 1,
          continuations: 1,
          uncountedCalls: 1,
          chartMs: 300,
          modelStartMs: 400,
          firstTextMs: 5400,
          totalMs: 25400,
          answerChars: 12,
          crisisNotice: 0,
          missingTables: 2,
        },
      ],
    ])
  })

  it('leaves out what was not told: no thinking tokens, no first letter, no chart time', () => {
    const meter = startTurnMeter('destiny', ON)!
    meter.turn('ko')
    meter.stream.observer.onRequest('first', MODEL)
    meter.stream.onSettled({ text: '', end: 'error' })
    const record = lines[0][1] as Record<string, unknown>
    expect(record).toMatchObject({
      ...{ outcome: 'failed', variant: 'a', calls: 1, uncountedCalls: 1 },
      ...{ requestedModel: MODEL, servedModel: 'none' },
    })
    for (const key of ['thinkingTokens', 'firstTextMs', 'chartMs'])
      expect(record).not.toHaveProperty(key)
  })

  it.each([
    ['whole', 'complete', 'answered'],
    ['part', 'cut', 'cut'],
    ['part', 'error', 'cut'],
    ['all of it||FOLLOWUP||["a', 'cut', 'answered'],
    ['', 'complete', 'empty'],
    ['', 'error', 'failed'],
  ] as const)('%s + %s = %s', (text, end, outcome) => {
    const meter = startTurnMeter('destiny', ON)!
    meter.turn('ko')
    meter.stream.onSettled({ text, end })
    expect(lines[0][1]).toMatchObject({ outcome })
  })

  it('a crisis notice is counted, a refused topic is a notice without one, a repeat has no call', () => {
    for (const close of ['crisis', 'refused', 'replay'] as const) {
      const meter = startTurnMeter('destiny', ON)!
      meter.turn('ko')
      meter.close(close)
    }
    const told = lines.map(([, r]) => r as Record<string, unknown>)
    expect(told.map((r) => [r.outcome, r.crisisNotice, r.calls])).toEqual([
      ['notice', 1, 0],
      ['notice', 0, 0],
      ['replay', 0, 0],
    ])
    expect(told[0].requestedModel).toBe('none')
  })

  it('writes one line, whatever ends the turn first', () => {
    const meter = startTurnMeter('destiny', ON)!
    meter.turn('ko')
    meter.stream.onSettled({ text: 'a', end: 'complete' })
    meter.close('failed')
    expect(lines).toHaveLength(1)
  })

  it('a request that was turned away before it was a turn has no line', () => {
    startTurnMeter('destiny', ON)!.close('failed')
    expect(lines).toEqual([])
  })

  it('never breaks the turn: a logger that throws is swallowed', () => {
    vi.mocked(logger.info).mockImplementation(() => {
      throw new Error('disk full')
    })
    const meter = startTurnMeter('destiny', ON)!
    meter.turn('ko')
    expect(() => meter.close('failed')).not.toThrow()
  })
})

describe('no place for words', () => {
  it('odd numbers become 0, a model name that the price list does not know becomes "other"', () => {
    const meter = startTurnMeter('destiny', ON)!
    meter.turn('ko')
    const odd = 'SECRET-MARK' as unknown as number
    meter.missing(odd)
    meter.stream.observer.onRequest('first', 'claude-SECRET-MARK')
    meter.stream.observer.onFinished({
      requestedModel: 'claude-SECRET-MARK',
      servedModel: 'SECRET-MARK',
      fallback: false,
      complete: true,
      usage: {
        inputTokens: odd,
        outputTokens: Number.NaN,
        cacheReadTokens: -3,
        cacheWriteTokens: Infinity,
        thinkingTokens: odd,
        usd: odd,
      },
    })
    meter.stream.onSettled({ text: 'SECRET-MARK', end: 'complete' })
    expect(JSON.stringify(lines)).not.toContain('SECRET')
    expect(lines[0][1]).toMatchObject({
      requestedModel: 'other',
      servedModel: 'other',
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      usdMicro: 0,
      missingTables: 0,
      answerChars: 11,
    })
  })
})
