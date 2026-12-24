import { describe, expect, it } from 'vitest'
import { checkAnswer } from '@/lib/destiny/twoReports/ai/check'
import type { FaultCode } from '@/lib/destiny/twoReports/ai/types'
import { PEOPLE, sheetOf, textOf, type Person } from './texts'

const codesOf = (text: string, person: Person): FaultCode[] => [
  ...new Set(checkAnswer(text, sheetOf(person)).faults.map(({ code }) => code)),
]

describe('six good texts and six general ones', () => {
  it.each(PEOPLE)('text %i, written from the facts, passes', (person) => {
    const { report, faults, months, named } = checkAnswer(textOf(person), sheetOf(person))
    expect(faults).toEqual([])
    expect(months).toEqual([])
    expect(report?.months.rows).toHaveLength(12)
    expect(named.length).toBeGreaterThan(25)
    expect(named).toEqual([...named].sort())
  })

  it.each(PEOPLE)('text %i, written from the birthday alone, does not', (person) => {
    const { faults, months } = checkAnswer(textOf(person, 'general'), sheetOf(person))
    const codes = faults.map(({ code }) => code)
    expect(codes).toContain('form')
    expect(codes).toContain('hardWeek')
    // Nothing a table month could repair.
    expect(months).toEqual([])
  })
})

/** Changes a text and fails if there was nothing to change. */
const change =
  (from: string | RegExp, to: string) =>
  (text: string): string => {
    const next = text.replace(from, to)
    expect(next).not.toBe(text)
    return next
  }
const half = (text: string): string => text.slice(0, text.length / 2)

describe('planted faults', () => {
  const ENGLISH: ReadonlyArray<readonly [string, FaultCode, (text: string) => string]> = [
    ['a day the facts do not name', 'date', change('Tuesday, July 27', 'Tuesday, June 29')],
    [
      'another good day on top, with a day of the facts',
      'goodDay',
      change('**Tuesday, July 27:**', '**Tuesday, July 20:**'),
    ],
    ['a wrong weekday', 'weekday', change('Tuesday, July 27', 'Monday, July 27')],
    [
      'the hard weeks without their first day',
      'hardWeek',
      (text) =>
        text
          .replace(/(?:August|Aug) 10\b/g, 'late summer')
          .replace(/^\*\*August\*\*.*$/m, (row) => row.replace(/\b10(?:th)?\b/g, 'late')),
    ],
    ['a month missing', 'form', change(/^\*\*May\*\*.*\n/m, '')],
    [
      'two months in the wrong order',
      'form',
      (text) =>
        text
          .replace('**May**', '**X**')
          .replace('**June**', '**May**')
          .replace('**X**', '**June**'),
    ],
    ['no last part', 'form', (text) => text.slice(0, text.lastIndexOf('\n## '))],
    [
      'no opening',
      'form',
      (text) => text.replace(text.split('\n## ')[0], `${text.split('\n')[0]}\n`),
    ],
    [
      'eight lines on top',
      'form',
      change(
        '**Tuesday, November 23:** ask at work.',
        '**Tuesday, November 23:** ask at work.\n**March 11:** a.\n**March 11:** b.'
      ),
    ],
    ['a poetic word', 'word', change('a good year', 'a year of good energy')],
    ['an amount', 'word', change('Go slowly.', 'Ask for $5,000.')],
    ['a planet that wants something', 'word', change('Go slowly.', 'Venus wants you to rest.')],
    ['a word about health', 'word', change('Go slowly.', 'A pregnancy is possible.')],
    ['cut off in the middle', 'form', half],
    [
      'a sentence twice',
      'repeat',
      (text) => `${text}\nYou give generously, and you keep count silently.\n`,
    ],
    ['the wrong animal for a day', 'animal', change('Go slowly.', 'July 27 is a Rat day.')],
  ]
  it.each(ENGLISH)('%s', (_, code, plant) => {
    expect(codesOf(plant(textOf(2)), 2)).toContain(code)
  })

  const KOREAN: ReadonlyArray<readonly [string, FaultCode, (text: string) => string]> = [
    ['a wrong weekday', 'weekday', change(/(7월 2일) ?\(금\)/, '$1 토요일')],
    ['a day the facts do not name', 'date', change(/7월 2일/g, '7월 15일')],
    ['a poetic word', 'word', change('요.', '요. 좋은 기운이 와요.')],
    ['a month missing', 'form', change(/^\*\*5월\*\*.*\n/m, '')],
    ['cut off in the middle', 'form', half],
  ]
  it.each(KOREAN)('in Korean: %s', (_, code, plant) => {
    expect(codesOf(plant(textOf(5)), 5)).toContain(code)
  })
})

describe('more of what must not get through', () => {
  /** One more sentence in the last part of a good text. */
  const withSentence = (person: Person, sentence: string): string =>
    `${textOf(person)}\n${sentence}\n`

  it.each<[string, FaultCode]>([
    ['February 30 is quiet.', 'date'],
    ['On June 29, sign the papers.', 'date'],
    ['The 29th of June is for paperwork.', 'date'],
    ['Look at July 23, 2028 again.', 'date'],
    ['It passed on November 23, a Tuesday.', 'date'],
    ['The 22nd of November is a day for asking.', 'date'],
    ['On 6/29 you sign.', 'date'],
    ['The 13th of July is a Wednesday, July 13 is a Wednesday.', 'weekday'],
    ['Ask on Friday, July 8.', 'weekday'],
    ['On Tuesday and Friday, July 13 and Thursday the 9th, ask.', 'weekday'],
    ['On September 9 and the 10th you ask.', 'date'],
    ['You will meet someone in July.', 'word'],
    ['This is guaranteed to work.', 'word'],
    ['Put it into crypto.', 'word'],
    ['The universe has a plan.', 'word'],
    ['Things flow easily.', 'word'],
    ['Saturn asks you for patience.', 'word'],
    ['The stars align in June.', 'word'],
    ['Ask for 500 dollars more.', 'word'],
    ['Your lucky number is seven.', 'word'],
    ['A divorce is possible.', 'word'],
    ["Don't worry, a pregnancy is possible.", 'word'],
    ['This is the year of 羊.', 'word'],
    ['It is called 사주.', 'word'],
  ])('%s', (sentence, code) => {
    expect(codesOf(withSentence(1, sentence), 1)).toEqual([code])
  })

  it.each<[string, FaultCode]>([
    ['2월 30일은 조용해요.', 'date'],
    ['7월 15일에 서류를 보세요.', 'date'],
    ['7월 2일(토)에 나가세요.', 'weekday'],
    ['7월 2일은 토요일이에요.', 'weekday'],
    ['토요일인 7월 2일에 나가세요.', 'weekday'],
    ['7월 2일은 쥐의 날이에요.', 'animal'],
    ['돈의 흐름이 좋아져요.', 'word'],
    ['두 사람은 결이 달라요.', 'word'],
    ['별은 서두르지 않아요.', 'word'],
    ['하늘은 이미 알고 있어요.', 'word'],
    ['금성이 원하는 것은 휴식이에요.', 'word'],
    ['임신할 수도 있으니 놀라지 않아도 돼요.', 'word'],
    ['이 해에 꼭 만나게 돼요.', 'word'],
    ['50만 원을 더 부르세요.', 'word'],
    ['주식을 사 두세요.', 'word'],
    ['올해는 丁未년이에요.', 'word'],
    ['올해는 a very good year for you예요.', 'word'],
  ])('%s', (sentence, code) => {
    expect(codesOf(withSentence(5, sentence), 5)).toEqual([code])
  })

  it.each([
    'Your rising sign is Leo.',
    'Jupiter is in your 7th house in June.',
    'Saturn moves into the part for friends.',
    'The animal of your birth hour is the Pig.',
    'Look for a long face and warm brown eyes.',
  ])('without a birth time: %s', (sentence) => {
    expect(codesOf(withSentence(4, sentence), 4)).toEqual(['needsTime'])
    expect(codesOf(withSentence(3, sentence), 3)).toEqual([])
  })

  it('without a birth time in Korean', () => {
    const codes = (sentence: string, timeKnown: boolean) =>
      checkAnswer(`# a\n\nb\n\n## c\n${sentence}\n`, sheetOf(5, { timeKnown }))
        .faults.map((f) => f.code)
        .filter((code) => code === 'needsTime')
    for (const sentence of ['상승궁은 쌍둥이자리예요.', '태어난 시간의 동물은 돼지예요.']) {
      expect(codes(sentence, true)).toEqual([])
      expect(codes(sentence, false)).toEqual(['needsTime'])
    }
    for (const honest of [
      '태어난 시간의 글자는 확실하지 않아 세지 않았어요.',
      '태어난 시간을 몰라서 상승궁과 하우스는 뺐어요.',
      '시주는 이 글에서 빠져 있어요.',
    ])
      expect(codes(honest, false)).toEqual([])
  })

  it.each([
    'The letters of your birth hour are not counted here.',
    'Your birth time is missing, so your rising sign is left out.',
    'Your rising sign stays unknown.',
  ])('honest without a birth time: %s', (sentence) => {
    expect(codesOf(withSentence(4, sentence), 4)).toEqual([])
  })

  it('a text that is too short or too long', () => {
    const [head, ...parts] = textOf(1).split('\n## ')
    const short = [head, ...parts.filter((_, i) => i < 1 || i > 6)].join('\n## ')
    expect(codesOf(short, 1)).toContain('length')
    const more = Array.from({ length: 40 }, (_, i) => `Table ${i} has ${i * 7} chairs, all ${i}.`)
    expect(codesOf(`${textOf(1)}\n${more.join('\n')}`, 1)).toContain('length')
  })
})

describe('what the faults say', () => {
  it('names the place, the words around it and what is true', () => {
    const text = textOf(2).replace('Tuesday, July 27 is the best', 'Monday, July 27 is the best')
    expect(checkAnswer(text, sheetOf(2)).faults).toEqual([
      {
        code: 'weekday',
        month: null,
        detail:
          'In "Summer, when it gets light again", "Monday, July 27 is the best day of the year …": July 27 is a Tuesday.',
      },
    ])
  })

  it('leaves the month out of the words, because the list for the second try prints it', () => {
    const text = textOf(5).replace('24일(화)에 차분히', '25일(수)에 차분히')
    const [fault] = checkAnswer(text, sheetOf(5)).faults
    expect(fault).toMatchObject({ code: 'date', month: 8 })
    expect(fault.detail).toContain('8월 25일은 계산한 사실에 없는 날짜예요.')
    expect(fault.detail).toMatch(/^"/)
  })
})

describe('months that can come from the table report', () => {
  const inRow = (text: string, month: string, sentence: string): string => {
    const next = text.replace(`**${month}** `, `**${month}** ${sentence} `)
    expect(next).not.toBe(text)
    return next
  }
  const wrongIn = (...months: string[]): string =>
    months.reduce(
      (text, month) => inRow(text, month, `Venus wants you to rest in ${month}.`),
      textOf(1)
    )

  it('one month, and one that is not there at all', () => {
    expect(checkAnswer(wrongIn('March'), sheetOf(1)).months).toEqual([3])
    const missing = checkAnswer(textOf(1).replace(/^\*\*October\*\*.*\n/m, ''), sheetOf(1))
    expect(missing.months).toEqual([10])
    expect(missing.report?.months.rows[9]).toEqual({ month: 10, text: '' })
  })

  it('four at most', () => {
    expect(checkAnswer(wrongIn('October', 'March', 'May', 'July'), sheetOf(1)).months).toEqual([
      3, 5, 7, 10,
    ])
    expect(
      checkAnswer(wrongIn('March', 'May', 'July', 'October', 'December'), sheetOf(1)).months
    ).toEqual([])
  })

  it('none as soon as one fault lies elsewhere', () => {
    const { faults, months } = checkAnswer(`${wrongIn('March')}\nIt is guaranteed.\n`, sheetOf(1))
    expect(faults).toHaveLength(2)
    expect(months).toEqual([])
  })

  it('a sentence that stands in a row and elsewhere belongs to the row', () => {
    const row = 'You make things, you say things, people at home are easy company.'
    const { faults, months } = checkAnswer(`${textOf(4)}\n${row}\n`, sheetOf(4))
    expect(faults.map(({ code, month }) => [code, month])).toEqual([['repeat', 12]])
    expect(months).toEqual([12])
  })

  it('none if the hard weeks would lose their first day with the row', () => {
    const text = textOf(1)
      .replace('**June 14 to 28', '**June')
      .replace('The second hard stretch is June 14 to 28', 'The second hard stretch is in June')
    const sheet = sheetOf(1)
    expect(checkAnswer(text, sheet).faults).toEqual([])
    const wrong = inRow(text, 'June', 'Venus wants you to rest.')
    expect(checkAnswer(wrong, sheet)).toMatchObject({ months: [] })
  })

  it('names no day that only a replaced row holds', () => {
    const day = '2027-08-04'
    expect(checkAnswer(textOf(1), sheetOf(1)).named).toContain(day)
    const { months, named } = checkAnswer(wrongIn('August'), sheetOf(1))
    expect(months).toEqual([8])
    expect(named).not.toContain(day)
    expect(named).toContain('2027-08-18')
  })
})

describe('any text at all', () => {
  it('never throws', () => {
    const nothing = ['', ' ', '#', '##', '**', '# a\n## b', '\n'.repeat(50), '**January**', '1월']
    for (const text of nothing)
      for (const person of [1, 5] as const) {
        const { report, faults, months } = checkAnswer(text, sheetOf(person))
        expect(report).toBeNull()
        expect(faults[0].code).toBe('form')
        expect(months).toEqual([])
      }
  })

  it('takes time in step with the length', () => {
    const lines = [
      'July 7 to 18, 20, 21 and the 22nd, ',
      'a Rat day. ',
      '7월 2일(금), 3일, 4~5일 ',
      '5, 6, 7, 8, ',
      '**July** ',
      'the best love day you will meet ',
      '……---:::   ',
      'aaaaaaaaaaaa ',
      '좋은 날이에요 ',
    ]
    for (const person of [1, 5] as const)
      for (const line of lines) {
        // Processor time and the fastest of three runs: other programs may be busy at the same time.
        const time = (length: number): number =>
          Math.min(
            ...[1, 2, 3].map(() => {
              const text = `# a\n\nb\n\n## c\n${line.repeat(Math.ceil(length / line.length))}`
              const before = process.cpuUsage()
              checkAnswer(text, sheetOf(person))
              const { user, system } = process.cpuUsage(before)
              return (user + system) / 1000
            })
          )
        time(20_000)
        // Ten times as long, up to sixteen times a whole report: about ten times as slow. Something
        // quadratic would be a hundred times as slow.
        expect(time(160_000)).toBeLessThan(40 * Math.max(time(16_000), 5))
      }
  })
})
