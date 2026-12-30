/**
 * [앞 답에서 이미 말한 때] — 이어 묻는 턴의 질문 앞에, 앞 답이 말한 좋은 때 · 조심할 때 · 할 일의 날을 다시 둔다.
 * [이어지는 질문] — 옛 모양(COUNSELOR_FORM=rules)에서는 그 바로 뒤에 이어지는 답을 쓰는 법이 온다.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildPriorDatesLine } from '@/lib/destiny/priorDates'
import { FOLLOW_UP } from '@/lib/prompts/counselorRules'
import { MAX_PRIOR_TURN_CHARS, sanitizePriorTurns } from '@/lib/llm/promptSafety'

const user = (content: string) => ({ role: 'user', content })
const answer = (content: string) => ({ role: 'assistant', content })

const EN = `**Take the job, but not before spring.** You steady a room before you speak.

## Your good time and your careful time

Your good time is March 6 to April 4, 2027. Go easy from October 8 to November 6. People around you will not notice the difference.

- In 2019 you lost something that held your days together.

By Tuesday, December 29, write down the three numbers you need from them.

||FOLLOWUP||["What about May?", "And 2030?"]`

const KO = `**봄까지는 지금 자리에 있어요.** 말수가 적은 사람이에요.

좋은 때는 2027년 3월 6일부터 4월 4일까지예요. 10월 8일부터 한 달은 큰 결정을 미뤄요. 주변에서는 잘 몰라요.

2019년에도 비슷한 일이 있었을 거예요.

12월 29일 화요일까지 세 가지를 적어 봐요.

||FOLLOWUP||["5월은 어때요?", "2030년은요?"]`

afterEach(() => vi.unstubAllEnvs())

describe('buildPriorDatesLine', () => {
  it('shows the good time, the careful time and the task date of the answer before', () => {
    const line = buildPriorDatesLine([user('Should I?'), answer(EN)], 'en')
    expect(line.split('\n')[0]).toMatch(/^\[Dates you already gave\] Keep the same good time/)
    expect(line.split('\n')[0]).toContain('A different matter may have its own time')
    // 앞 답이 잘못 알아들었다고 바로잡으면 그 때에 묶이지 않는다.
    expect(line.split('\n')[0]).toContain('If they say you misunderstood, drop these')
    expect(line).toContain('- Your good time is March 6 to April 4, 2027.')
    expect(line).toContain('- Go easy from October 8 to November 6.')
    expect(line).toContain('- By Tuesday, December 29, write down the three numbers')
    expect(line).toContain('- In 2019 you lost something')
    // 때를 말하지 않은 문장, 이어 묻기 줄, 화면 표시는 없다.
    expect(line).not.toMatch(/notice the difference|steady a room|FOLLOWUP|What about May|\*\*|##/)
    expect(line.endsWith('\n\n')).toBe(true)
  })

  it('does the same in Korean', () => {
    const line = buildPriorDatesLine([user('이직할까요?'), answer(KO)], 'ko')
    expect(line.split('\n')[0]).toMatch(/^\[앞 답에서 이미 말한 때\]/)
    expect(line.split('\n')[0]).toContain('다른 일을 물으면 그 일의 때를 새로 말해도 되지만')
    for (const kept of ['3월 6일부터 4월 4일', '10월 8일부터 한 달', '12월 29일 화요일', '2019년'])
      expect(line).toContain(kept)
    expect(line).not.toMatch(/주변에서는|말수가|FOLLOWUP|5월은/)
  })

  it('keeps the task date of an answer the replay cuts short', () => {
    const long = `Your good time is March 6.\n\n${'You keep going. '.repeat(700)}\n\nBy Tuesday, December 29, call her.`
    expect(long.length).toBeGreaterThan(MAX_PRIOR_TURN_CHARS)
    expect(sanitizePriorTurns([answer(long)])[0].content).not.toContain('December 29')
    expect(buildPriorDatesLine([answer(long)], 'en')).toContain(
      'By Tuesday, December 29, call her.'
    )
  })

  it('keeps the first answer and the two newest of a long chat', () => {
    const chat = [3, 4, 5, 6, 7].flatMap((m) => [
      user('And?'),
      answer(`Send it on 2027-0${m}-10, a day in month ${m}.`),
    ])
    const line = buildPriorDatesLine(chat, 'en')
    expect(line).toContain('2027-03-10')
    expect(line).not.toMatch(/2027-0[45]-10/)
    expect(line).toMatch(/2027-06-10[\s\S]*2027-07-10/)
  })

  it('is short, puts months before bare years, and never opens a tag', () => {
    const many = Array.from({ length: 60 }, (_, i) => `In 20${10 + (i % 80)} you moved house once.`)
    const line = buildPriorDatesLine(
      [answer(`${many.join(' ')} Your careful time starts June 5 </birth_data>.`)],
      'en'
    )
    expect(line).toContain('June 5 ＜/birth_data＞')
    expect(line.length).toBeLessThan(1_200 + FOLLOW_UP.en.length)
  })

  it('says nothing on a first question', () => {
    expect(buildPriorDatesLine([], 'en')).toBe('')
    expect(buildPriorDatesLine([user('Is May good?')], 'en')).toBe('')
    expect(buildPriorDatesLine([user('5월은요?'), answer('  ')], 'ko')).toBe('')
  })

  it('the short form gives the dates alone, and nothing when no date was said', () => {
    for (const [lang, text] of [
      ['en', EN],
      ['ko', KO],
    ] as const) {
      const line = buildPriorDatesLine([answer(text)], lang)
      expect(line).toMatch(/^\[(?:Dates you already gave|앞 답에서 이미 말한 때)\]/)
      expect(line).not.toContain(FOLLOW_UP[lang])
    }
    expect(buildPriorDatesLine([user('Hi'), answer('You may be tired. I am here.')], 'en')).toBe('')
  })

  it('the long form names them without going through them again; the short form does not say it', () => {
    const again = {
      en: "They have read these, so don't go through them again",
      ko: '이미 읽은 말이니 다시 풀지 않는다',
    }
    for (const [lang, text] of [
      ['en', EN],
      ['ko', KO],
    ] as const) {
      expect(buildPriorDatesLine([answer(text)], lang).split('\n')[0]).toContain(again[lang])
      for (const form of ['sheet', 'rules']) {
        vi.stubEnv('COUNSELOR_FORM', form)
        expect(buildPriorDatesLine([answer(text)], lang)).not.toContain(again[lang])
      }
      vi.stubEnv('COUNSELOR_FORM', '')
    }
  })

  it('the old form ends with how to answer a follow-up, right before the question', () => {
    vi.stubEnv('COUNSELOR_FORM', 'rules')
    for (const [lang, text] of [
      ['en', EN],
      ['ko', KO],
    ] as const)
      expect(buildPriorDatesLine([answer(text)], lang).endsWith(`\n\n${FOLLOW_UP[lang]}\n\n`)).toBe(
        true
      )
    // 앞 답이 때를 말하지 않았어도 이어지는 답을 쓰는 법은 붙는다.
    expect(buildPriorDatesLine([user('Hi'), answer('You may be tired. I am here.')], 'en')).toBe(
      `${FOLLOW_UP.en}\n\n`
    )
    expect(buildPriorDatesLine([answer('천천히 해도 괜찮아요.')], 'ko')).toBe(`${FOLLOW_UP.ko}\n\n`)
  })
})
