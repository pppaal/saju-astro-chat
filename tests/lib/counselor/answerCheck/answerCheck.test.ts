/** 답 맞춰 보기 — 틀리게 심은 말은 잡고, 바른 말과 갈리는 말은 잡지 않는다. */
import { describe, expect, it } from 'vitest'
import {
  answerChecker,
  checkAnswer,
  type AnswerFacts,
  type AnswerLang,
} from '@/lib/counselor/answerCheck'
import { ONE, TWO } from './people'
import { PLANTED } from './planted'

const named = (a: string, b: string): AnswerFacts => ({
  ...TWO,
  people: TWO.people.map((p, i) => ({ ...p, name: [a, b][i] })),
})
const TWO_EN = named('Seoyeon', 'Minjae')
const factsFor = (who: 'one' | 'two', lang: AnswerLang) =>
  who === 'one' ? ONE : lang === 'en' ? TWO_EN : TWO

describe('a wrong fact put in on purpose', () => {
  it.each(PLANTED)('%s %s %s', (who, lang, kind, wrong, right) => {
    const facts = factsFor(who, lang)
    const found = checkAnswer(wrong, lang, facts)
    expect(found.map((f) => f.kind)).toContain(kind)
    for (const f of found) {
      expect(f.data).not.toBe('')
      expect(wrong.slice(f.at, f.end)).toContain(f.claim)
    }
    expect(checkAnswer(right, lang, facts)).toEqual([])
  })
  it('covers both languages and both counselors', () => {
    expect(PLANTED.length).toBeGreaterThanOrEqual(60)
    const groups = new Set(PLANTED.map(([who, lang]) => `${who} ${lang}`))
    expect(groups.size).toBe(4)
  })
})

/** 처음 규칙이 잘못 잡았던 말들 — 다시 잡으면 안 된다. */
const SILENT: ReadonlyArray<readonly [string, AnswerLang, AnswerFacts, string, string[]?]> = [
  [
    'the year is only in the question',
    'ko',
    ONE,
    '정식으로 여는 날은 4월 18일(화)이 좋아요. 준비가 일찍 끝나면 5일(수)도 괜찮아요.',
    ['2028년 봄에 가게를 열려고 해요.'],
  ],
  [
    'a bare day borrows the month before it',
    'ko',
    ONE,
    '2027년 1월 둘째 주가 좋아요. 9일 토요일이 가장 편해요.',
  ],
  ['next month by the calendar', 'ko', ONE, '2027년 3월 25일(목)이나 5일(월)이 좋아요.'],
  [
    'the chart of one year has other houses',
    'ko',
    ONE,
    '생일에 뽑는 한 해 차트에서는 토성이 6하우스에 있어요.',
  ],
  [
    'a transit is not the birth place',
    'en',
    ONE,
    'In 2027 Saturn moves into Aries, and Jupiter is in Leo.',
  ],
  [
    'an if is not a claim',
    'ko',
    ONE,
    '사주에 물이 하나도 없으면 물가를 찾으라고 하지만, 본인은 달라요.',
  ],
  [
    'the end year of a span is not named by the pair',
    'ko',
    ONE,
    '2022년부터 2032년까지 丁卯(정묘) 10년이에요.',
  ],
  ['next year by its name', 'ko', ONE, '내년 정미년에는 일이 늘어요.'],
  ['four birth pillars in a row', 'ko', ONE, '사주는 무오년 임술월 임술일 임인시예요.'],
  ['January still belongs to the year before', 'ko', ONE, '2027년 1월은 아직 丙午(병오)년이에요.'],
  [
    'a star borrowed from across',
    'ko',
    ONE,
    '명궁의 맞은편인 천이궁에서 빌려 오면 천기와 태음이에요.',
  ],
  ['somebody without data', 'en', ONE, "Your husband's Moon is in Leo."],
  [
    'a guest planet in the other one’s house',
    'ko',
    TWO,
    '서연 님의 달이 민재 님의 6하우스에 들어가요.',
  ],
  [
    'different acts on the same day',
    'ko',
    ONE,
    '계약은 2027년 3월 5일이 좋아요. 이사는 2027년 3월 5일을 피하세요.',
  ],
  ['an age by Korean count', 'ko', ONE, '2030년(53세)에 자리가 바뀌어요.'],
  ['past dates told as a story', 'ko', ONE, '2026년 9월 12일에 있었던 일이 떠오르실 거예요.'],
  [
    'a far year that the question names',
    'ko',
    ONE,
    '**쓰기 좋은 날**\n\n5월 12일 월요일은 상의에 좋아요. 18일 일요일은 쉬세요.',
    ['2050년에는 어때요?', '2031년 5월은 어때요?'],
  ],
  [
    'a far year that the answer itself opens with',
    'en',
    ONE,
    'May 2031 is a good month to settle a role.\n\n**Good days**\n\nMonday, May 12 is good for a talk.',
  ],
  ['a meaning in front of the letter is not its sound', 'ko', ONE, '물(癸)이 흙(戊)을 적셔요.'],
  [
    'ten years as the calculation writes them',
    'en',
    ONE,
    'Your cycle from age 44 to 53 (2022 to 2032) is about money.',
  ],
  [
    'a planet across from the other one’s sign',
    'en',
    TWO_EN,
    'Your Mercury sits exactly across from his sun in Pisces, so you think in different ways.',
  ],
  [
    'a planet that already has its own sign in front',
    'en',
    ONE,
    'Your Scorpio Sun and your Moon and Saturn in Virgo help each other to finish.',
  ],
  [
    'the chart that joins two people',
    'en',
    TWO_EN,
    'The composite chart (the relationship as its own entity) has Sun in Leo and Moon in Scorpio.',
  ],
  [
    'nothing after the follow-up mark',
    'ko',
    ONE,
    '좋아요.\n||FOLLOWUP||["2027년 2월 30일은 어때요?"]',
  ],
]

describe('what cannot be compared for sure is not a finding', () => {
  it.each(SILENT)('%s', (_, lang, facts, answer, talk) => {
    expect(checkAnswer(answer, lang, facts, talk)).toEqual([])
  })
  it('says nothing about a birth without a time, a city or a sex', () => {
    const [p] = ONE.people
    const bare: AnswerFacts = {
      ...ONE,
      people: [
        {
          ...p,
          sex: null,
          pillars: { year: p.pillars.year },
          elements: null,
          cycles: [],
          sky: p.sky && { ...p.sky, houses: null, cusps: null, milestones: [] },
          ziwei: null,
        },
      ],
    }
    const answer =
      '태어난 시간은 癸卯(계묘)예요. 여덟 글자에 물이 하나도 없어요. 토성은 6하우스에 있고, 명궁에는 거문이 있어요. 2022년부터 2032년까지의 10년은 戊辰(무진)이에요.'
    expect(checkAnswer(answer, 'ko', bare)).toEqual([])
    expect(checkAnswer(answer, 'ko', ONE).map((f) => f.kind)).toEqual([
      'pillar',
      'element',
      'house',
      'palace_star',
      'cycle',
    ])
  })
})

describe('shape of an answer', () => {
  it('reads tables, lists and bold text and points into the text as it was written', () => {
    const answer = [
      '## 태어난 자리',
      '',
      '| 행성 | 자리 | 하우스 |',
      '| --- | --- | --- |',
      '| 토성 | 처녀자리 | 6하우스 |',
      '',
      '- **서명은 2027년 3월 5일 목요일**이 좋아요.',
    ].join('\n')
    const found = checkAnswer(answer, 'ko', ONE)
    expect(found.map((f) => f.kind)).toEqual(['house', 'weekday'])
    expect(answer.slice(found[0].at, found[0].end)).toBe('6하우스')
    expect(answer.slice(found[1].at, found[1].end)).toBe('2027년 3월 5일 목요일')
  })
  it('gives the same list every time and never the clock', () => {
    const [, , , wrong] = PLANTED[0]
    expect(checkAnswer(wrong, 'ko', ONE)).toEqual(checkAnswer(wrong, 'ko', ONE))
  })
  it.each([
    ['one', 'ko'],
    ['one', 'en'],
    ['two', 'ko'],
    ['two', 'en'],
  ] as const)('a growing answer gets the same findings as a whole one (%s, %s)', (who, lang) => {
    const facts = who === 'one' ? ONE : TWO
    const answer = PLANTED.filter(([w, l]) => w === who && l === lang)
      .map(([, , , wrong, right], i) => `${i % 4 ? '' : '## 1\n'}- ${right} ${wrong}\n\n${wrong}`)
      .join('\n\n')
    const grow = answerChecker(lang, facts)
    const step = 41
    for (let end = step; end < answer.length + step; end += step) {
      const part = answer.slice(0, end)
      expect(grow(part)).toEqual(checkAnswer(part, lang, facts))
    }
    // 앞이 바뀌거나 짧아져도 같다.
    for (const other of [
      '| 토성 | 6하우스',
      '| 하',
      '|',
      answer.slice(300),
      answer.slice(0, 500),
      answer,
    ])
      expect(grow(other)).toEqual(checkAnswer(other, lang, facts))
    expect(grow(answer).length).toBeGreaterThan(8)
  })
  it('stays fast on a long answer', () => {
    const long = PLANTED.map(([, , , , right]) => right).join('\n\n')
    const t = performance.now()
    checkAnswer(long.repeat(4), 'ko', ONE)
    expect(performance.now() - t).toBeLessThan(1500)
  })
})
