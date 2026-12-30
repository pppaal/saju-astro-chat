/**
 * What a question says about time beyond single months: a stretch, a season, a weekday, a deadline, one
 * date. The first case is the one the last blind reading lost: "between autumn 2027 and spring 2028, a
 * Saturday" went out without that spring and without a Saturday.
 */
import { describe, expect, it } from 'vitest'
import { askedSpan, deadlineOf, namedDates, wishedWeekdays } from '@/lib/destiny/askedSpan'

const TODAY = '2026-12-26'
const span = (text: string, today = TODAY) => {
  const months = askedSpan(text, today).map((m) => `${m.year}-${m.month}`)
  return months.length ? `${months[0]}~${months[months.length - 1]} ${months.length}` : ''
}

describe('a stretch or a season', () => {
  it.each([
    ['식은 2027년 가을부터 2028년 봄 사이에 하고 싶어요.', '2027-9~2028-5 9'],
    ['내년 가을에서 후년 봄 사이가 좋을까요?', '2027-9~2028-5 9'],
    ['3월부터 6월까지 중에 언제 옮길까요?', '2027-3~2027-6 4'],
    ['2028년 봄은 어때요?', '2028-3~2028-5 3'],
    ['내년 겨울에 이사해도 돼요?', '2027-12~2028-2 3'],
    ['between fall 2027 and spring 2028, which weekend?', '2027-9~2028-5 9'],
    ['fall 2027 to spring 2028', '2027-9~2028-5 9'],
    ['any good month from September to March?', '2027-9~2028-3 7'],
    ['September 2027 through February 2028', '2027-9~2028-2 6'],
    ['november to february', '2027-11~2028-2 4'],
    ['should we do it next spring?', '2027-3~2027-5 3'],
    ['thinking of a wedding in the summer of 2028', '2028-6~2028-8 3'],
    ['is spring 2028 better?', '2028-3~2028-5 3'],
    // The winter we are in has not ended.
    ['should i move this winter?', '2026-12~2027-2 3'],
    // Said at the end of December, the summer of "this year" is the one that comes.
    ['올여름에 가게를 열까요?', '2027-6~2027-8 3'],
    ['올 여름에 이사해도 돼요?', '2027-6~2027-8 3'],
    ['올겨울에 옮겨도 될까요?', '2026-12~2027-2 3'],
    ['그럼 여름은 어때요?', '2027-6~2027-8 3'],
    ['여름 어때', '2027-6~2027-8 3'],
    ["how's my summer looking", '2027-6~2027-8 3'],
    ['how will my spring be', '2027-3~2027-5 3'],
    ['what about my summer', '2027-6~2027-8 3'],
    ['내년 여름에 제 가게를 열어도 될까요?', '2027-6~2027-8 3'],
  ])('%s', (text, months) => expect(span(text)).toBe(months))

  it.each([
    'did i fall in love too fast?',
    'I fell for him last fall. Is he the one?',
    '작년 가을부터 올해 봄까지 힘들었어요.',
    'we were together from 2019 to 2024',
    'March and June are both open',
    '3월이랑 6월 중에요',
    '9월에 옮겨도 돼요?',
    'I work nine to five',
    '올봄에 헤어졌어요.',
    '여름 날씨가 좋네요',
    // Longer than a year is a question about years.
    'from spring 2027 to winter 2029',
  ])('not one: %s', (text) => expect(span(text)).toBe(''))
})

it('올여름 in spring is the summer of the same year', () =>
  expect(span('올여름에 여행 가도 돼요?', '2026-04-10')).toBe('2026-6~2026-8 3'))

describe('a weekday they wish for', () => {
  it.each([
    ['토요일이면 좋겠어요.', [6]],
    ['주말로 잡고 싶어요', [0, 6]],
    ['a Saturday, if we can', [6]],
    ['which Friday or Saturday in May?', [5, 6]],
    ['on a weekday please', [1, 2, 3, 4, 5]],
    ['이번 주 토요일에 만나요', []],
    ['매주 토요일에 일해요', []],
    ['주말마다 엄마한테 가요', []],
    ['I work every weekend', []],
    ['can i tell him next Friday?', []],
  ])('%s', (text, days) => expect(wishedWeekdays(text)).toEqual(days))
})

describe('dates and deadlines', () => {
  it('reads the next such date', () => {
    expect(namedDates("i'm in a wedding may 15", TODAY)).toEqual(['2027-05-15'])
    expect(namedDates('5월 15일이나 6/3 중에', TODAY)).toEqual(['2027-05-15', '2027-06-03'])
    expect(namedDates('the 3rd of March, or December 30', TODAY)).toEqual([
      '2026-12-30',
      '2027-03-03',
    ])
    expect(namedDates('3월 말에요. open 24/7, 12% off', TODAY)).toEqual([])
  })
  it('finds the newest deadline within six weeks', () => {
    const buyout = "company's offering me a buyout, they want an answer by january 29."
    expect(deadlineOf(['what day do i tell them?', '2033?', buyout], TODAY)).toBe('2027-01-29')
    expect(deadlineOf(['언제 말하죠?', '1월 말까지 답을 달래요'], TODAY)).toBe('2027-01-31')
    expect(deadlineOf(['1월 29일까지예요'], TODAY)).toBe('2027-01-29')
    expect(deadlineOf(['my lease is up march 31'], TODAY)).toBeNull()
    expect(deadlineOf(['my birthday is january 29'], TODAY)).toBeNull()
  })
})
