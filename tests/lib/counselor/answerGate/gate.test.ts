/** 답의 흐름에 끼우는 문 — 그대로 지나가는 길, 고쳐 쓰는 길, 무엇이 잘못되어도 글이 남는 길. */
import { describe, expect, it, vi } from 'vitest'
import { checkAnswer } from '@/lib/counselor/answerCheck'
import {
  answerGate,
  MAX_REWRITES,
  withoutSentences,
  type AnswerTally,
  type GateOptions,
  type RewriteJob,
} from '@/lib/counselor/answerGate/gate'
import { ONE } from '../answerCheck/people'

const check = Promise.resolve((answer: string) => checkAnswer(answer, 'ko', ONE))
/** 위쪽의 흐름 — 조각들 사이에 틈을 두고, error 를 주면 끝에서 던진다. */
function upstream(chunks: readonly string[], error?: Error) {
  let i = 0
  const cancelled = vi.fn()
  const stream = new ReadableStream<string>({
    async pull(c) {
      await new Promise((r) => setTimeout(r, 0))
      if (i < chunks.length) c.enqueue(chunks[i++])
      else if (error) c.error(error)
      else c.close()
    },
    cancel: cancelled,
  })
  return { stream, cancelled }
}
async function read(stream: ReadableStream<string>) {
  const out: string[] = []
  const reader = stream.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return { out, text: out.join(''), error: null }
      out.push(value)
    }
  } catch (error) {
    return { out, text: out.join(''), error }
  }
}
async function run(chunks: readonly string[], options: Partial<GateOptions>, error?: Error) {
  const tallies: AnswerTally[] = []
  const gate = answerGate(upstream(chunks, error).stream, {
    mode: 'repair',
    check,
    onDone: (t) => tallies.push(t),
    ...options,
  })
  const result = await read(gate)
  expect(tallies).toHaveLength(1)
  return { ...result, tally: tallies[0] }
}
/** 글을 n 자씩 자른다 — 모델의 조각은 문장과 상관없이 끊긴다. */
const cut = (text: string, n: number) => text.match(new RegExp(`[\\s\\S]{1,${n}}`, 'g')) ?? []

const RIGHT = '서명은 2027년 3월 5일 금요일이 좋아요.'
const WRONG = '서명은 2027년 3월 5일 목요일이 좋아요.'
const CLEAN = `**네, 봄이 좋아요.** 서두르지 마세요.\n\n## 언제\n\n- ${RIGHT} 오전이 편해요.\n- 4월은 쉬어 가세요.\n\n| 때 | 할 일 |\n|---|---|\n| 3월 | 서명 |\n\n||FOLLOWUP||["다음은요? 언제요?","왜 그런가요?"]`
const fix = async (job: RewriteJob) => job.part.replace('목요일', '금요일')

describe('count', () => {
  it('passes every piece on as it came and counts at the end', async () => {
    const chunks = cut(CLEAN.replace(RIGHT, WRONG), 7)
    const rewrite = vi.fn(fix)
    const { out, tally } = await run(chunks, { mode: 'count', rewrite })
    expect(out).toEqual(chunks)
    expect(rewrite).not.toHaveBeenCalled()
    expect(tally).toEqual({
      mode: 'count',
      checked: true,
      found: { weekday: 1 },
      left: 1,
      calls: 0,
      rewritten: 0,
      dropped: 0,
      kept: 0,
    })
  })
  it('hands an upstream error on after the text, and still counts', async () => {
    const boom = new Error('boom')
    const { text, error, tally } = await run([WRONG], { mode: 'count' }, boom)
    expect(text).toBe(WRONG)
    expect(error).toBe(boom)
    expect(tally.left).toBe(1)
  })
  it.each<[string, () => GateOptions['check']]>([
    ['no data', () => Promise.resolve(null)],
    ['a load that fails', () => Promise.reject(new Error('x'))],
    [
      'a check that throws',
      () =>
        Promise.resolve(() => {
          throw new Error('x')
        }),
    ],
    ['a load that never ends', () => new Promise<null>(() => {})],
  ])('%s leaves the answer alone', async (_, broken) => {
    for (const mode of ['count', 'repair'] as const) {
      const { text, error, tally } = await run([WRONG], { mode, check: broken(), rewrite: fix })
      expect(text).toBe(WRONG)
      expect(error).toBeNull()
      expect(tally.checked).toBe(false)
      expect(tally.calls).toBe(0)
    }
  })
})

describe('repair', () => {
  it.each([1, 3, 17, 4000])(
    'a clean answer comes out letter for letter (pieces of %i)',
    async (n) => {
      const rewrite = vi.fn(fix)
      const { text, tally } = await run(cut(CLEAN, n), { rewrite })
      expect(text).toBe(CLEAN)
      expect(rewrite).not.toHaveBeenCalled()
      expect(tally).toMatchObject({ checked: true, found: {}, left: 0, calls: 0 })
    }
  )
  it('sends a finished clean sentence before the paragraph ends', async () => {
    const first = '네, 봄이 좋아요. '
    const { out } = await run([`${first}그다`, '음 말은 ', '나중이에요.'], { rewrite: fix })
    expect(out[0]).toBe(first)
  })
  it.each([1, 5, 4000])('rewrites only the part that is wrong (pieces of %i)', async (n) => {
    const rewrite = vi.fn(fix)
    const { text, tally } = await run(cut(CLEAN.replace(RIGHT, WRONG), n), { rewrite })
    expect(text).toBe(CLEAN)
    expect(rewrite).toHaveBeenCalledTimes(1)
    const [job] = rewrite.mock.calls[0]
    expect(job.part).toBe(`- ${WRONG} 오전이 편해요.`)
    expect(job.wrong).toEqual([
      { claim: '2027년 3월 5일 목요일', data: expect.stringContaining('금요일') },
    ])
    expect(tally).toMatchObject({ found: { weekday: 1 }, left: 0, calls: 1, rewritten: 1 })
  })
  it('tells what of the paragraph is already on the screen', async () => {
    const rewrite = vi.fn(fix)
    const { text } = await run([`봄이 좋아요. ${WRONG} 오전이 편해요.\n끝이에요.`], { rewrite })
    expect(text).toBe(`봄이 좋아요. ${RIGHT} 오전이 편해요.\n끝이에요.`)
    expect(rewrite.mock.calls[0][0]).toMatchObject({
      before: '봄이 좋아요. ',
      part: `${WRONG} 오전이 편해요.`,
    })
  })
  it('leaves the sentence out when the second writing is still wrong', async () => {
    const { text, tally } = await run([`봄이 좋아요.\n\n- ${WRONG} 오전이 편해요.\n- 쉬세요.`], {
      rewrite: async (job) => job.part,
    })
    expect(text).toBe('봄이 좋아요.\n\n- 오전이 편해요.\n- 쉬세요.')
    expect(tally).toMatchObject({ calls: 1, dropped: 1, rewritten: 0, left: 0 })
  })
  it('leaves out a whole row or line when nothing else is in it', async () => {
    const table = `때를 적어요.\n\n| 날 | 일 |\n|---|---|\n| 2027년 3월 5일 목요일 | 서명 |\n| 4월 | 휴식 |\n`
    const { text } = await run([table], { rewrite: async () => '' })
    expect(text).toBe('때를 적어요.\n\n| 날 | 일 |\n|---|---|\n| 4월 | 휴식 |\n')
  })
  it('keeps the line break when the sentence before it is already out', async () => {
    const { text } = await run([`봄이 좋아요. ${WRONG}\n쉬세요.`], { rewrite: async () => '' })
    expect(text).toBe('봄이 좋아요. \n쉬세요.')
  })
  it('never empties the start of an answer', async () => {
    const { text, tally } = await run([WRONG], { rewrite: async () => '' })
    expect(text).toBe(WRONG)
    expect(tally).toMatchObject({ kept: 1, dropped: 0, left: 1 })
  })
  it.each([
    ['fails', async () => Promise.reject(new Error('x'))],
    ['gives nothing', async () => null],
  ] as const)('a call that %s sends the text as it was written', async (_, rewrite) => {
    const answer = `봄이 좋아요.\n${WRONG}\n쉬세요.`
    const { text, tally } = await run(cut(answer, 4), { rewrite })
    expect(text).toBe(answer)
    expect(tally).toMatchObject({ calls: 1, kept: 1 })
  })
  it(`calls at most ${MAX_REWRITES} times, and not when time is short`, async () => {
    const answer = ['봄이 좋아요.', WRONG, WRONG, WRONG, WRONG].join('\n')
    const rewrite = vi.fn(fix)
    const { text, tally } = await run([answer], { rewrite })
    expect(rewrite).toHaveBeenCalledTimes(MAX_REWRITES)
    expect(text).toBe(['봄이 좋아요.', RIGHT, RIGHT, WRONG, WRONG].join('\n'))
    expect(tally).toMatchObject({ calls: 2, rewritten: 2, kept: 2, left: 2 })

    const late = vi.fn(fix)
    const short = await run([answer], { rewrite: late, rewriteUntil: Date.now() - 1 })
    expect(late).not.toHaveBeenCalled()
    expect(short.text).toBe(answer)
  })
  it('an upstream error comes after all the text that was held, without a call', async () => {
    const boom = new Error('boom')
    const rewrite = vi.fn(fix)
    const { text, error } = await run(
      ['봄이 좋아요. 서명은 2027년 3월 5일 목요일'],
      { rewrite },
      boom
    )
    expect(text).toBe('봄이 좋아요. 서명은 2027년 3월 5일 목요일')
    expect(error).toBe(boom)
    expect(rewrite).not.toHaveBeenCalled()
  })
  it('an answer without a word stays without a word', async () => {
    const { out, error } = await run([], { rewrite: fix })
    expect(out).toEqual([])
    expect(error).toBeNull()
    const failed = await run([], { rewrite: fix }, new Error('boom'))
    expect(failed.out).toEqual([])
    expect(failed.error).toBeInstanceOf(Error)
  })
  it('keeps reading the model while a part is written again', async () => {
    const chunks = [`봄이 좋아요.\n${WRONG}\n`, '쉬세요. ', '끝이에요.']
    const { stream } = upstream(chunks)
    let open = () => {}
    const gate = new Promise<void>((resolve) => {
      open = resolve
    })
    let read1 = 0
    const counted = stream.pipeThrough(
      new TransformStream<string, string>({
        transform(chunk, c) {
          read1++
          c.enqueue(chunk)
        },
      })
    )
    const out = answerGate(counted, {
      mode: 'repair',
      check,
      rewrite: async (job) => {
        await gate
        return fix(job)
      },
    })
    const reading = read(out)
    await new Promise((r) => setTimeout(r, 30))
    expect(read1).toBe(chunks.length)
    open()
    expect((await reading).text).toBe(`봄이 좋아요.\n${RIGHT}\n쉬세요. 끝이에요.`)
  })
  it('a reader who leaves stops the model and the call', async () => {
    const { stream, cancelled } = upstream([
      `봄이 좋아요.\n${WRONG}\n`,
      ...Array.from({ length: 500 }, () => '쉬세요. '),
    ])
    let signal: AbortSignal | undefined
    const reader = answerGate(stream, {
      mode: 'repair',
      check,
      rewrite: (_, s) => {
        signal = s
        return new Promise(() => {})
      },
    }).getReader()
    await reader.read()
    void reader.read()
    await vi.waitFor(() => expect(signal).toBeDefined())
    await reader.cancel('gone')
    expect(signal?.aborted).toBe(true)
    expect(cancelled).toHaveBeenCalledWith('gone')
  })
})

describe('withoutSentences', () => {
  const drop = (text: string, claim: string) =>
    withoutSentences(text, [
      {
        kind: 'weekday',
        claim,
        data: '',
        at: text.indexOf(claim),
        end: text.indexOf(claim) + claim.length,
      },
    ])
  it('keeps the list mark and drops a bold mark left alone', () => {
    expect(drop('- 하나예요. 둘이에요.', '하나')).toBe('- 둘이에요.')
    expect(drop('- **하나예요.** 둘이에요.', '하나')).toBe('- 둘이에요.')
    expect(drop('**하나예요. 둘이에요.** 셋이에요.', '둘')).toBe('하나예요. 셋이에요.')
    expect(drop('1. 하나예요.', '하나')).toBe('')
  })
})
