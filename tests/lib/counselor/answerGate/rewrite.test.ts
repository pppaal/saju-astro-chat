/** 고쳐 쓰는 작은 부름 — 무엇을 보내고, 돌아온 글 가운데 무엇만 받나. 모델은 부르지 않는다. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/llm/claude', () => ({ callClaude: vi.fn() }))

import { fitRewrite, REWRITE_LIMIT_MS, rewriteBy } from '@/lib/counselor/answerGate/rewrite'
import type { RewriteJob } from '@/lib/counselor/answerGate/gate'
import { callClaude } from '@/lib/llm/claude'

const JOB: RewriteJob = {
  before: '- 봄이 좋아요. ',
  part: '서명은 **2027년 3월 5일 목요일**이 좋아요. 오전이 편해요.',
  wrong: [{ claim: '2027년 3월 5일 목요일', data: '2027년 3월 5일 금요일' }],
}
const GOOD = '서명은 **2027년 3월 5일 금요일**이 좋아요. 오전이 편해요.'
const answer = (text: string, stopReason = 'end_turn') =>
  vi
    .mocked(callClaude)
    .mockResolvedValue({ text, stopReason } as Awaited<ReturnType<typeof callClaude>>)
const live = () => new AbortController().signal

beforeEach(() => vi.clearAllMocks())

describe('fitRewrite', () => {
  it('takes one corrected paragraph', () => {
    expect(fitRewrite(` ${GOOD}\n`, JOB)).toBe(GOOD)
    expect(fitRewrite(`<part>\n${GOOD}\n</part>`, JOB)).toBe(GOOD)
  })
  it.each([
    ['nothing', ''],
    ['two paragraphs', '하나예요.\n\n서명은 2027년 3월 5일 금요일이 좋아요.'],
    ['a note about the correction', `수정했어요:\n${GOOD}`],
    ['a tag', `<b>${GOOD}</b>`],
    ['the follow-up mark', `${GOOD}||FOLLOWUP||[]`],
    ['a number nobody gave', GOOD.replace('3월 5일', '3월 12일')],
    ['another language', 'Sign on Friday, March 5, 2027. The morning is easier for you.'],
    ['much more text', GOOD + ' 천천히 하세요.'.repeat(20)],
    ['almost nothing', '좋아요.'],
    ['a bold mark left open', GOOD.replace('일**', '일')],
    ['other table cells', GOOD.replace(' 오전', ' | 오전')],
  ])('refuses %s', (_, raw) => {
    expect(fitRewrite(raw, JOB)).toBe('')
  })
})

describe('rewriteBy', () => {
  it('sends the paragraph and the right rows, nothing else', async () => {
    answer(GOOD)
    expect(await rewriteBy('ko')(JOB, live())).toBe(GOOD)
    const [call] = vi.mocked(callClaude).mock.calls[0]
    expect(call.userPrompt).toBe(
      '<before>\n- 봄이 좋아요.\n</before>\n\n<part>\n서명은 **2027년 3월 5일 목요일**이 좋아요. 오전이 편해요.\n</part>\n\n<wrong>\n- "2027년 3월 5일 목요일" → 2027년 3월 5일 금요일\n</wrong>'
    )
    expect(call).toMatchObject({
      feature: 'counselor.check',
      maxTokens: 4000,
      timeoutMs: REWRITE_LIMIT_MS,
      retryOnTransportError: false,
    })
    expect(call.systemPrompt).toMatch(/[가-힣]/)
    answer(GOOD)
    await rewriteBy('en')(JOB, live())
    expect(vi.mocked(callClaude).mock.calls[1][0].systemPrompt).not.toMatch(/[가-힣]/)
  })
  it.each(['- ', '  - ', '2. ', '### ', '> '])('puts the list mark "%s" back', async (mark) => {
    answer(GOOD)
    expect(await rewriteBy('ko')({ ...JOB, before: '', part: `${mark}${JOB.part}` }, live())).toBe(
      `${mark}${GOOD}`
    )
    expect(vi.mocked(callClaude).mock.calls[0][0].userPrompt).toContain(`<part>\n${JOB.part}`)
  })
  it('a year at the start of a line is not a list mark', async () => {
    answer(GOOD)
    await rewriteBy('ko')({ ...JOB, part: `2027. ${JOB.part}` }, live())
    expect(vi.mocked(callClaude).mock.calls[0][0].userPrompt).toContain('<part>\n2027. ')
  })
  it('an unusable text is "", a cut one is null, a failed call throws', async () => {
    answer('좋아요.')
    expect(await rewriteBy('ko')(JOB, live())).toBe('')
    answer(GOOD, 'max_tokens')
    expect(await rewriteBy('ko')(JOB, live())).toBeNull()
    vi.mocked(callClaude).mockRejectedValue(new Error('down'))
    await expect(rewriteBy('ko')(JOB, live())).rejects.toThrow('down')
  })
  it('stops with the reader and at its own limit', async () => {
    const seen: AbortSignal[] = []
    vi.mocked(callClaude).mockImplementation(({ abortSignal }) => {
      seen.push(abortSignal!)
      return new Promise((_, reject) =>
        abortSignal!.addEventListener('abort', () => reject(new Error('stopped')))
      )
    })
    const reader = new AbortController()
    const gone = rewriteBy('ko')(JOB, reader.signal)
    reader.abort()
    await expect(gone).rejects.toThrow('stopped')
    await expect(rewriteBy('ko', 20)(JOB, live())).rejects.toThrow('stopped')
    expect(seen.every((s) => s.aborted)).toBe(true)
  })
})
