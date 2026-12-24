/**
 * Two options of callClaude for a long text that is written once and that nobody may read before it is
 * checked: no piece of a broken answer in a log, and no cache for turns that are never asked again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: log }))
import { callClaude, type CallClaudeOptions } from '@/lib/llm/claude'

const DRAFT = 'A draft nobody may see.'
const ASKED: CallClaudeOptions = {
  feature: 'year.ai',
  systemPrompt: 'the instruction',
  priorTurns: [
    { role: 'user', content: 'the sheet' },
    { role: 'assistant', content: DRAFT },
  ],
  userPrompt: 'the faults',
}
const answer = vi.fn()
const logged = () => JSON.stringify([log.info, log.warn, log.error].map((l) => l.mock.calls))
const sent = () => JSON.parse(answer.mock.calls[0][1].body)

beforeEach(() => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key')
  vi.stubGlobal('fetch', answer)
  answer.mockReset()
  Object.values(log).forEach((l) => l.mockClear())
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('an answer that arrives cut in half', () => {
  const half = () => new Response(`{"content":[{"type":"text","text":"${DRAFT}`)

  it('privateText: the log says how long it was, not what it said', async () => {
    answer.mockResolvedValue(half())
    await expect(callClaude({ ...ASKED, privateText: true })).rejects.toThrow('parse failed')
    expect(logged()).toContain('JSON parse failed')
    expect(logged()).not.toMatch(/draft|nobody/)
    expect(log.warn.mock.calls[0][1]).toMatchObject({ length: 58 })
  })

  it('privateText: nor a piece of it in the words of the error', async () => {
    answer.mockResolvedValue(new Response(`${DRAFT} And no JSON around it.`))
    await expect(callClaude({ ...ASKED, privateText: true })).rejects.toThrow('parse failed')
    expect(logged()).not.toMatch(/draft|nobody/)
  })

  it('left out: the log is what it was', async () => {
    answer.mockResolvedValue(half())
    await expect(callClaude(ASKED)).rejects.toThrow('parse failed')
    expect(log.warn.mock.calls[0][1].preview).toContain(DRAFT)
  })
})

describe('the turns before the question', () => {
  const whole = () =>
    new Response(
      JSON.stringify({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' })
    )

  it('cacheTurns false: only the instruction is kept', async () => {
    answer.mockResolvedValue(whole())
    await callClaude({ ...ASKED, cacheTurns: false })
    expect(sent().system[0].cache_control).toBeTruthy()
    expect(sent().messages).toEqual([
      { role: 'user', content: 'the sheet' },
      { role: 'assistant', content: [{ type: 'text', text: DRAFT }] },
      { role: 'user', content: 'the faults' },
    ])
  })

  it('left out: the last turn is marked as before', async () => {
    answer.mockResolvedValue(whole())
    await callClaude(ASKED)
    expect(sent().messages[1].content[0].cache_control).toBeTruthy()
  })
})
