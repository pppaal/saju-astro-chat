/** 라우트가 부르는 한 곳 — 스위치, 언어, 로그에 남는 것, 멈출 시각. 그리고 SSE 안에서의 문. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/llm/claude', () => ({ callClaude: vi.fn(), callClaudeStream: vi.fn() }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { answerCheckGate, type AnswerCheckInput } from '@/lib/counselor/answerGate'
import { REWRITE_LIMIT_MS } from '@/lib/counselor/answerGate/rewrite'
import { callClaudeStream } from '@/lib/llm/claude'
import { streamClaudeAsSSE } from '@/lib/llm/claudeSSE'
import { logger } from '@/lib/logger'
import { ONE } from '../answerCheck/people'

const RIGHT = '봄이 좋아요.\n서명은 2027년 3월 5일 금요일이 좋아요.\n쉬세요.'
const WRONG = RIGHT.replace('금요일', '목요일')
const fix = vi.fn()
const input = (over: Partial<AnswerCheckInput> = {}): AnswerCheckInput => ({
  counselor: 'one',
  lang: 'ko',
  talk: ['계약은 언제가 좋아요?'],
  facts: async () => ONE,
  rewrite: fix,
  ...over,
})
const streamOf = (chunks: readonly string[], error?: Error) => {
  let i = 0
  return new ReadableStream<string>({
    pull(c) {
      if (i < chunks.length) c.enqueue(chunks[i++])
      else if (error) c.error(error)
      else c.close()
    },
  })
}
const pieces = (text: string) => text.match(/[\s\S]{1,6}/g) ?? []

/** 상담 라우트처럼 보낸 답 — 화면이 받은 글, 저장한 글, 환불했나. */
async function send(chunks: readonly string[], over?: Partial<AnswerCheckInput> | null, e?: Error) {
  vi.mocked(callClaudeStream).mockResolvedValue(streamOf(chunks, e))
  const onComplete = vi.fn()
  const onFailure = vi.fn()
  const res = await streamClaudeAsSSE({
    systemPrompt: 's',
    userPrompt: 'u',
    keepGeneratingOnDisconnect: true,
    onComplete,
    onFailure,
    ...(over === null ? {} : { gate: answerCheckGate(input(over)) }),
  })
  const body = await res.text()
  const frames = body
    .split('\n\n')
    .filter((f) => f.startsWith('data: '))
    .map((f) => JSON.parse(f.slice(6)) as { content: string; done: boolean; error?: string })
  return {
    body,
    shown: frames.map((f) => f.content).join(''),
    error: frames.at(-1)?.error,
    saved: onComplete.mock.calls,
    refunds: onFailure.mock.calls.length,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
  fix.mockImplementation(async (job: { part: string }) => job.part.replace('목요일', '금요일'))
})

describe('answerCheckGate', () => {
  it('there is no gate when switched off or in a third language', () => {
    expect(answerCheckGate(input({ mode: 'off' }))).toBeUndefined()
    expect(answerCheckGate(input({ lang: null }))).toBeUndefined()
    vi.stubEnv('COUNSELOR_CHECK', 'off')
    expect(answerCheckGate(input())).toBeUndefined()
  })
  it('counts by default, and the bytes are the same as without a gate', async () => {
    const chunks = pieces(WRONG)
    const plain = await send(chunks, null)
    const counted = await send(chunks)
    expect(counted.body).toBe(plain.body)
    expect(counted.saved).toEqual(plain.saved)
    expect(fix).not.toHaveBeenCalled()
    expect(logger.info).toHaveBeenCalledTimes(1)
  })
  it('writes only counts and kinds to the log', async () => {
    await send(pieces(WRONG), { mode: 'repair', counselor: 'couple' })
    expect(vi.mocked(logger.info).mock.calls).toEqual([
      [
        '[counselor-check]',
        {
          counselor: 'couple',
          mode: 'repair',
          checked: true,
          found: { weekday: 1 },
          left: 0,
          calls: 1,
          rewritten: 1,
          dropped: 0,
          kept: 0,
        },
      ],
    ])
  })
  it('saves the repaired text that was shown', async () => {
    const { shown, saved, refunds } = await send(pieces(WRONG), { mode: 'repair' })
    expect(shown).toBe(RIGHT)
    expect(saved).toEqual([[RIGHT]])
    expect(refunds).toBe(0)
  })
  it.each(['count', 'repair'] as const)('%s: refunds exactly when it did before', async (mode) => {
    const drop = new Error('drop')
    for (const [chunks, error] of [
      [[], undefined],
      [[], drop],
      [[' \n'], undefined],
      [pieces('봄이 좋아요. 서명은'), drop],
    ] as const) {
      const plain = await send(chunks, null, error)
      const gated = await send(chunks, { mode }, error)
      expect(gated.refunds).toBe(plain.refunds)
      expect(gated.shown).toBe(plain.shown)
      expect(gated.saved).toEqual(plain.saved)
      expect(gated.error).toBe(plain.error)
    }
  })
  it('goes on and saves when the visitor has left', async () => {
    let next = () => {}
    vi.mocked(callClaudeStream).mockResolvedValue(
      new ReadableStream<string>({
        async start(c) {
          c.enqueue('봄이 좋아요.\n')
          await new Promise<void>((resolve) => {
            next = resolve
          })
          c.enqueue(WRONG.slice(8))
          c.close()
        },
      })
    )
    const onComplete = vi.fn()
    const res = await streamClaudeAsSSE({
      systemPrompt: 's',
      userPrompt: 'u',
      keepGeneratingOnDisconnect: true,
      onComplete,
      gate: answerCheckGate(input({ mode: 'repair' })),
    })
    const reader = res.body!.getReader()
    await reader.read()
    await reader.cancel()
    next()
    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledWith(RIGHT))
  })
  it('starts no call that could not end before the answer has to stop', async () => {
    const soon = await send(pieces(WRONG), {
      mode: 'repair',
      deadlineAt: Date.now() + REWRITE_LIMIT_MS - 1000,
    })
    expect(soon.shown).toBe(WRONG)
    expect(fix).not.toHaveBeenCalled()
    const early = await send(pieces(WRONG), {
      mode: 'repair',
      deadlineAt: Date.now() + REWRITE_LIMIT_MS + 60_000,
    })
    expect(early.shown).toBe(RIGHT)
  })
  it('facts that cannot be loaded change nothing', async () => {
    for (const facts of [
      async () => null,
      async () => Promise.reject(new Error('x')),
      () => {
        throw new Error('x')
      },
    ]) {
      const { shown } = await send(pieces(WRONG), { mode: 'repair', facts })
      expect(shown).toBe(WRONG)
    }
    expect(fix).not.toHaveBeenCalled()
  })
})
