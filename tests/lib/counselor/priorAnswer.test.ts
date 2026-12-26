/** 다음 질문에 함께 보내는 앞 답의 짧은 기억 — 무엇이 남고, 언제나 같은 글인가. */
import { describe, expect, it } from 'vitest'
import { PRIOR_ANSWER_CHARS, rememberAnswer, rememberAnswers } from '@/lib/counselor/priorAnswer'

const filler = (n: number) =>
  Array.from(
    { length: n },
    (_, i) => `이 말은 그저 자리를 채우는 문장이에요 ${'가'.repeat(i % 7)}.`
  ).join(' ')
const LONG = [
  '옮겨도 돼요. 2027년 가을이 가장 나아요.',
  '## 일하는 방식',
  `혼자 끝내는 일을 잘해요. ${filler(60)} 4월 25일은 피해요. ${filler(60)}`,
  '| 때 | 할 일 |\n|---|---|\n| 2028년 봄 | **계약**을 다시 읽기 |\n| 그다음 | 표에만 있는 말 |',
  '## 돈',
  `${filler(1)} **연봉**은 말로 정하지 말아요. ${filler(60)} 2029년에는 다시 정해요.`,
  '### 끝으로',
  '계약서를 먼저 받아요. 그다음에 말해요.',
  '||FOLLOWUP||["그럼 3월은요?"]',
].join('\n\n')

describe('앞 답의 짧은 기억', () => {
  it('짧은 답은 그대로 간다', () => {
    const short = '## 제목\n\n| 표 | 표 |\n|---|---|\n| 1 | 2 |\n\n그대로예요.'
    expect(rememberAnswer(short)).toBe(short)
    expect(rememberAnswer('')).toBe('')
  })

  it('긴 답은 제목, 첫 문장, 때를 말한 문장과 표의 줄, 첫 문단과 끝 문단이 원래 순서로 남는다', () => {
    const memory = rememberAnswer(LONG)
    expect(memory.length).toBeLessThanOrEqual(PRIOR_ANSWER_CHARS)
    expect(memory.split('\n')).toEqual([
      '(앞 답을 줄여 실었어요. 실제 답은 훨씬 길었어요.)',
      '옮겨도 돼요. 2027년 가을이 가장 나아요.',
      '## 일하는 방식',
      // 달마다의 표는 답의 때가 있는 곳이다 — 때를 말한 줄만 남는다.
      '혼자 끝내는 일을 잘해요. 4월 25일은 피해요. 2028년 봄 / 계약을 다시 읽기.',
      '## 돈',
      '이 말은 그저 자리를 채우는 문장이에요 . 2029년에는 다시 정해요.',
      '### 끝으로',
      '계약서를 먼저 받아요. 그다음에 말해요.',
    ])
  })

  it('같은 답은 언제나 같은 글이고, 영어 답은 영어로 줄였다고 적는다', () => {
    expect(rememberAnswer(LONG)).toBe(rememberAnswer(LONG))
    const en = `## Work\n\nYou finish things alone.\n\n${'This one only fills the room. '.repeat(200)}\n\nCall them in May 2028.`
    const memory = rememberAnswer(en)
    expect(memory).toBe(
      '(Shortened here. The answer they got was much longer.)\n## Work\nYou finish things alone. Call them in May 2028.'
    )
  })

  it('첫 문단이 아주 길면 앞부분만 통째로 담는다', () => {
    const memory = rememberAnswer(`${filler(300)}\n\n## 끝\n\n4월에 말해요.`)
    expect(memory.length).toBeLessThan(1_100)
    expect(memory).toMatch(/## 끝\n4월에 말해요\.$/)
  })

  it('때를 말한 문장이 아무리 많아도 정한 길이를 넘지 않는다', () => {
    const many = Array.from(
      { length: 400 },
      (_, i) => `## ${i}\n\n${2027 + (i % 9)}년 ${1 + (i % 12)}월에는 서류를 다시 읽고 답을 해요.`
    ).join('\n\n')
    const memory = rememberAnswer(many)
    expect(memory.length).toBeLessThanOrEqual(PRIOR_ANSWER_CHARS)
    expect(memory.length).toBeGreaterThan(PRIOR_ANSWER_CHARS * 0.8)
    // 띄어 쓰지 않은 한 덩이도 마찬가지다.
    expect(rememberAnswer('가'.repeat(50_000)).length).toBeLessThanOrEqual(PRIOR_ANSWER_CHARS)
  })

  it('묻는 사람의 말은 그대로 두고, 짧은 답의 모양에서는 전에 자르던 답만 줄인다', () => {
    const turns = [
      { role: 'user', content: filler(300) },
      { role: 'assistant', content: LONG, sources: { saju: true } },
    ]
    const long = rememberAnswers(turns, { long: true })
    expect(long[0]).toEqual(turns[0])
    expect(long[1]).toEqual({ ...turns[1], content: rememberAnswer(LONG) })
    expect(LONG.length).toBeLessThan(8_000)
    expect(rememberAnswers(turns, { long: false })[1]).toEqual(turns[1])
    const longer = [{ role: 'assistant', content: LONG.repeat(3) }]
    expect(rememberAnswers(longer, { long: false })[0].content.length).toBeLessThanOrEqual(
      PRIOR_ANSWER_CHARS
    )
  })
})
