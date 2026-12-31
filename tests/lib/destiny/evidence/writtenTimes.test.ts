/**
 * Every time written in the question gets its rows in the evidence versions, also when it stands in another sentence
 * than the question. Without the evidence option nothing changes (last block).
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'
import { coupleWanted } from '@/lib/compatibility/coupleRawTables'
import { addDaysYmd, ymdInTz } from '@/lib/destiny/fullDate'
import { timeTexts } from '@/lib/destiny/lifeYearQuery'
import {
  countedLines,
  wantedFor,
  wantsNoTable,
  type WantedTables,
} from '@/lib/destiny/rawTables/extras'
import { calendarSpans, contactSpan, wholeLife } from '@/lib/destiny/rawTables/load'
import { MOST_WRITTEN } from '@/lib/destiny/rawTables/writtenExtras'
import { KINDS, NO_TIME, SPLIT, type TimeCase } from './writtenTimes.cases'

const NOW = new Date('2026-12-30T03:00:00Z')
const TODAY = '2026-12-30'
const SOURCES = { saju: true, astro: true }
const ZONE = 'Asia/Seoul'
const BORN = 1990
const langOf = (q: string) => (/[가-힣]/.test(q) ? 'ko' : 'en')
type Turn = { role: string; content: string }
/** 'today' is the version without the evidence option. */
type Mode = 'evidence' | 'today'

const spansOf = (mode: Mode = 'evidence') => {
  const evidence = mode === 'evidence' ? (0 as const) : undefined
  const { ahead } = wholeLife({ birthDate: `${BORN}-04-18` } as never, TODAY)
  return {
    today: TODAY,
    timeZone: ZONE,
    years: { from: BORN, through: 2026 + ahead },
    ...calendarSpans(TODAY, { evidence }),
    contacts: contactSpan(TODAY, evidence),
  }
}
const wanted = (q: string, earlier: Turn[] = [], mode: Mode = 'evidence') =>
  wantedFor(timeTexts(q, earlier), spansOf(mode), {
    birthYear: BORN,
    sources: SOURCES,
    ...(mode === 'evidence' ? { evidence: 0 as const } : {}),
  })

/** What the model has for this question: the standing tables plus the added rows. */
function has(w: WantedTables | null, mode: Mode) {
  const shown = spansOf(mode)
  const within = (d: string, r: { from: string; through: string }) => d >= r.from && d <= r.through
  return {
    day: (d: string) => within(d, shown.days) || !!w?.dates.includes(d),
    month: (m: string) =>
      within(`${m}-15`, shown.months) ||
      !!w?.months.some((x) => x.startDate <= `${m}-15` && x.endDate >= `${m}-15`),
    year: (y: number) =>
      within(`${y}`, { from: '1990', through: '2080' }) || !!w?.years.includes(y),
  }
}
const missingOf = (c: TimeCase, mode: Mode = 'evidence') => {
  const w = wanted(c.q, [], mode)
  const got = has(w, mode)
  const lines = w ? countedLines(w, langOf(c.q)).join('\n') : ''
  return [
    ...(c.days ?? []).filter((d) => !got.day(d)),
    ...(c.months ?? []).filter((m) => !got.month(m)),
    ...(c.years ?? []).filter((y) => !got.year(y)),
    ...(c.named && !lines.includes(c.named) ? [`${c.named} | ${lines}`] : []),
  ]
}

describe('a date in another sentence than the question', () => {
  it('has 36 questions', () => expect(SPLIT).toHaveLength(36))
  it.each(SPLIT)('$q', (c) => expect(missingOf(c)).toEqual([]))
  it('today’s version is left alone: it still misses 15 of them', () => {
    expect(SPLIT.filter((c) => missingOf(c, 'today').length)).toHaveLength(15)
  })
})

describe('other ways to write a time', () => {
  it('has at least 40 kinds', () => expect(KINDS.length).toBeGreaterThanOrEqual(40))
  it.each(KINDS)('$q', (c) => expect(missingOf(c)).toEqual([]))
})

const named = (q: string, mode: Mode = 'evidence') => {
  const w = wanted(q, [], mode)
  return w ? countedLines(w, langOf(q)).join('\n') : ''
}
describe('a time counted from something else than today is no date', () => {
  it.each([
    '생일 지나고 일주일 뒤에 건강검진을 받아요. 괜찮을까요?',
    '퇴사하고 딱 6개월 뒤에 가게를 열 거예요. 될까요?',
    '졸업하면 한 달 뒤에 유학 가요. 잘할까요?',
    '계약일로부터 30일 뒤에 잔금이에요. 될까요?',
    '헤어진 지 3주 뒤에 연락이 왔어요. 왜일까요?',
    '결혼하고 10년 뒤에 이혼했어요. 제 탓일까요?',
    '결혼 5년 전부터 알던 사이예요. 계속 갈까요?',
    '입사하고 5년 뒤면 승진 대상이래요. 될까요?',
    "I haven't heard from my dad in 2 weeks. Is he angry?",
    "I haven't been home in 5 years. Should I go?",
    'I finished school in 3 years. Was it worth it?',
    'The last Friday in July is my final day. Good?',
  ])('%s', (q) => expect(named(q)).toBe(''))
  it.each([
    ['수술이 2주 뒤예요. 괜찮을까요?', '2주 뒤 = 2027-01-13'],
    ['친구하고 2주 뒤에 여행 가요. 괜찮을까요?', '2주 뒤 = 2027-01-13'],
    ['엄마 2주 전에 입원하셨어요. 괜찮을까요?', '2주 전 = 2026-12-16'],
    ['헤어진 게 2주 전이에요. 돌아올까요?', '2주 전 = 2026-12-16'],
    ['아빠가 10년 전에 떠났어요. 왜일까요?', '10년 전 = 2016'],
    ['I leave in 2 weeks. Am I ready?', 'in 2 weeks = 2027-01-13'],
    ["I haven't told him I leave in 2 weeks. Should I?", 'in 2 weeks = 2027-01-13'],
  ])('but this one is: %s', (q, line) => expect(named(q)).toContain(line))
})

describe('a day without a year next to another sentence with one', () => {
  const dates = (q: string) => wanted(q)?.dates ?? []
  it.each([
    ['전세 만기가 2028년 2월 20일이에요. 11월 6일에 이사해요. 괜찮을까요?', '2027-11-06'],
    ['My visa ends in August 2030. The interview is July 22. Will I pass?', '2027-07-22'],
    ['Next year I retire. On April 9 I tell my boss. Good idea?', '2027-04-09'],
    ['2029년 4월 2일에 결혼해요. 4월 1일에 부모님이 오세요. 괜찮을까요?', '2029-04-01'],
    ['내후년에 식을 올려요. 날짜는 6월 30일이에요. 좋은 날인가요?', '2028-06-30'],
  ])('has the next one to come and the one of that year: %s', (q, day) =>
    expect(dates(q)).toContain(day)
  )
  it.each([
    ['2027년 12월 31일로 계약이 끝나요. 1월 10일에 새 회사로 가요. 괜찮을까요?', '2028-01-10'],
    ['2024년 12월 24일에 만났어요. 1월 5일에 헤어졌어요. 왜일까요?', '2025-01-05'],
    ['We met on December 24, 2024. We split on January 5. Why?', '2025-01-05'],
    ['2025년 11월 20일에 헤어졌고 2월 14일에 다시 만났어요. 이번엔 갈까요?', '2026-02-14'],
    ['I moved out on Nov 20, 2025. On Feb 14 he came back. Can I trust it?', '2026-02-14'],
  ])('goes on across New Year: %s', (q, day) => expect(dates(q)).toContain(day))
  it('reads a date with dashes like one with slashes', () =>
    expect(dates('8-14-2027 is the wedding. Good?')).toContain('2027-08-14'))
})

describe('a past year in another sentence is not the year of the month that is asked', () => {
  const monthsOf = (q: string, mode: Mode = 'evidence') => [
    ...new Set((wanted(q, [], mode)?.dates ?? []).map((d) => d.slice(0, 7))),
  ]
  const JULY = Array.from({ length: 31 }, (_, i) => addDaysYmd('2027-07-01', i))
  it.each([
    'We met in 2021. Which day in July is best for the wedding?',
    'I bought the house in 2021. How is July?',
    '2021년에 만났어요. 7월 며칠이 좋아요?',
    '2021년에 만났어요. 7월에 결혼하려면 언제가 좋아요?',
  ])('brings the days of the month to come: %s', (q) => expect(wanted(q)!.dates).toEqual(JULY))
  it.each([
    ['I bought the house in 2021. The roof work starts July 6. Will it hold?', '2021-07'],
    ['I lost my job on 3/2/2025. I start a new one on 7/12. Will it last?', '2025-07'],
    [
      '2023년 5월 4일에 수술했고 6월 1일에 재발했대요. 7월 9일에 또 검사예요. 괜찮을까요?',
      '2023-07',
    ],
  ])('and never that month of the past year: %s', (q, month) => {
    expect(monthsOf(q)).toContain('2027-07')
    expect(monthsOf(q)).not.toContain(month)
  })
  it.each([
    ['Why was last year so hard? What about March?', '2025-03'],
    ['작년엔 왜 힘들었죠? 3월은요?', '2025-03'],
    ['2024 was brutal. Why? And what about September?', '2024-09'],
    ['2024년 3월 12일은 어떤 날이었어요? 9월 14일은요?', '2024-09'],
  ])('but a question about the past keeps its year: %s', (q, month) =>
    expect(monthsOf(q)).toContain(month)
  )
  it('today’s version is left alone', () =>
    expect(monthsOf('We met in 2021. Which day in July is best for the wedding?', 'today')).toEqual(
      ['2021-07']
    ))
})

const NOTHING: WantedTables = {
  ...{ years: [], months: [], dates: [], contacts: [], birthdays: [], fast: [] },
  ...{ eclipses: false, counted: [] },
}
describe('numbers and birth dates are no asked times', () => {
  it.each(NO_TIME)('%s', (q) => {
    const { ziwei, left, ...w } = wanted(q) ?? NOTHING
    expect(w).toEqual(NOTHING)
    expect([ziwei?.years ?? [], ziwei?.months ?? [], left ?? []]).toEqual([[], [], []])
  })
})

describe('the limits', () => {
  const list = Array.from({ length: 70 }, (_, i) => addDaysYmd('2027-04-01', i * 5))
  it('brings 62 written days and names the rest', () => {
    const w = wanted(`후보가 많아요: ${list.join(', ')}. 다 좋은가요?`)!
    expect(w.dates).toEqual(list.slice(0, MOST_WRITTEN.days))
    expect(w.left).toEqual(list.slice(MOST_WRITTEN.days))
    expect(countedLines(w, 'ko').join('\n')).toContain(`계산하지 않음: ${w.left![0]}`)
  })
  it('keeps at most twelve written months and three spans of exact days', () => {
    const months = Array.from({ length: 20 }, (_, i) => `${2005 + i}년 ${1 + (i % 12)}월`)
    const w = wanted(`이사를 자주 했어요. ${months.join(', ')}이었어요. 정착할 수 있을까요?`)!
    expect(w.months.length).toBeLessThanOrEqual(2 * MOST_WRITTEN.months)
    expect(w.contacts.length).toBeLessThanOrEqual(MOST_WRITTEN.contactSpans)
    expect(w.left?.length).toBeGreaterThan(0)
  })
  it('a long span is answered by its months, not by its days', () => {
    const w = wanted('2023년 3월 5일부터 9월 20일까지 병원에 있었어요. 다 나을까요?')!
    expect(w.dates).toEqual(['2023-03-05', '2023-09-20'])
    expect(w.months.map((m) => m.startDate.slice(0, 7))).toEqual(
      expect.arrayContaining(['2023-04', '2023-06', '2023-08'])
    )
  })
})

describe('a span of days that somebody can choose from', () => {
  it.each([
    'We can hold the wedding any day from September 11 to October 30, 2027. Which one?',
    '결혼식은 2027년 9월 11일부터 10월 30일 사이면 아무 날이나 돼요. 언제가 좋을까요?',
    'We need a Saturday for the wedding, anywhere from September 11 to October 30, 2027. Not October 9, his brother is away. Which one?',
    '결혼식은 2027년 9월 11일부터 10월 30일 사이 토요일로 잡으려고요. 언제가 좋을까요?',
    // A weekday of something else, or one that is ruled out, never hides the other days.
    'My therapist sees me on Fridays. The wedding can be any day from September 11 to October 30, 2027. Which one?',
    'Not a Saturday please. Between September 11 and October 30, 2027, which day for the wedding?',
    '토요일은 안 돼요. 2027년 9월 11일부터 10월 30일 사이에 결혼하려면 언제가 좋아요?',
  ])('brings every day up to two months: %s', (q) => {
    const w = wanted(q)!
    expect(w.dates).toHaveLength(50)
    expect(w.left ?? []).toEqual([])
  })
  it('takes the span from the message before', () =>
    expect(
      wanted('토요일이면 좋겠어요.', [
        { role: 'user', content: '결혼식을 2027년 9월 11일부터 10월 30일 사이에 하려고요.' },
      ])!.dates
    ).toEqual(
      expect.arrayContaining(Array.from({ length: 50 }, (_, i) => addDaysYmd('2027-09-11', i)))
    ))
  it('beyond two months brings the weekday they named, and names the days without rows', () => {
    const w = wanted('We need a Saturday between March 1 and August 31, 2028. Which one?')!
    const saturdays = Array.from({ length: 26 }, (_, i) => addDaysYmd('2028-03-04', i * 7))
    expect(w.dates).toEqual(saturdays)
    expect(w.left).toHaveLength(27)
    expect(w.left![1]).toBe('2028-03-05~2028-03-10')
  })
  it.each([
    ['We can marry any day from March 1 to August 31, 2027. Which one?', 'en', 2],
    // '언제' with two named months brings the days of both, and the months between them stay without.
    ['2027년 3월 1일부터 8월 31일 사이에 결혼하려고요. 언제가 좋을까요?', 'ko', 62],
  ] as const)('names the days inside a longer span that have no rows: %s', (q, lang, rows) => {
    const w = wanted(q)!
    expect(w.dates).toHaveLength(rows)
    const gap = rows === 2 ? '2027-03-02~2027-08-30' : '2027-04-01~2027-07-31'
    expect(w.left).toEqual([gap])
    expect(countedLines(w, lang).join('\n')).toContain(
      `${lang === 'ko' ? '계산하지 않음' : 'Not calculated'}: ${gap}`
    )
  })
  it('says nothing about the days of a span of years', () =>
    expect(
      wanted('Will I be happy from January 1, 2027 to December 31, 2031?')!.left ?? []
    ).toEqual([]))
  it('gives a past stay of two months no rows for its days', () =>
    expect(wanted('2025년 3월 5일부터 4월 28일까지 병원에 있었어요. 다 나을까요?')!.dates).toEqual([
      '2025-03-05',
      '2025-04-28',
    ]))
})

describe('a time before the birth', () => {
  const said = (q: string, mode: Mode = 'evidence') => {
    const w = wanted(q, [], mode)
    return w ? countedLines(w, langOf(q)) : []
  }
  it('is named in the words of the scope block, and brings no rows', () => {
    const w = wanted(
      '부모님은 1985년에 결혼하셨어요. 저는 2024년 3월에 결혼했고요. 저도 잘 살까요?'
    )!
    expect(countedLines(w, 'ko')).toEqual(['기간 범위 밖: 1985 (태어나기 전)'])
    expect(w.months.map((m) => m.startDate)).toContain('2024-03-05')
    expect(said('My parents split in 1988. Did it shape me?')).toEqual([
      'Outside the range: 1988 (before birth)',
    ])
  })
  it.each([
    '아버지는 1955년에 태어나셨어요. 저랑 맞나요?',
    '1960년 부산에서 태어난 어머니랑 잘 지내고 싶어요',
    'My mother was born in 1960. Do we get along?',
  ])('but somebody’s year of birth is no asked time: %s', (q) => expect(wanted(q)).toBeNull())
  it('today’s version says nothing', () =>
    expect(said('My parents split in 1988. Did it shape me?', 'today')).toEqual([]))
})

describe('earlier messages', () => {
  const turns: Turn[] = [
    { role: 'user', content: '4월 10일에 면접이 있어요. 준비를 어떻게 할까요?' },
    { role: 'assistant', content: '차분히 준비해요.' },
  ]
  it('a date of the last two messages keeps its rows', () =>
    expect(wanted('붙으면 이사도 해야 할까요?', turns)?.dates).toContain('2027-04-10'))
  it('a date from further back does not', () => {
    const more = ['고마워요. 옷은요?', '말은 어떻게 할까요?'].flatMap((content) => [
      { role: 'user', content },
      { role: 'assistant', content: '편하게 해요.' },
    ])
    expect(wanted('붙으면 이사도 해야 할까요?', [...turns, ...more])?.dates ?? []).toEqual([])
  })
})

describe('Zi Wei speaks of the same times as the other two', () => {
  it('a past date brings its lunar year and month', () => {
    const w = wanted('2024년 2월 5일에 헤어졌어요. 다시 만날까요?')!
    // Lunar New Year 2024 was 10 February.
    expect(w.ziwei).toEqual({
      years: [2023],
      months: [{ from: '2024-02-05', through: '2024-02-05' }],
    })
  })
  it('a year inside the standing tables brings nothing', () =>
    expect(wanted('2029년에 결혼해요. 괜찮을까요?')?.ziwei?.years ?? []).toEqual([]))
  it('a year outside brings the row, for both people of a couple too', () => {
    expect(wanted('2015년에 이민 왔어요. 돌아갈까요?')!.ziwei!.years).toEqual([2015])
    const p = (birthDate: string, sex: 'male' | 'female') => ({
      ...{ birthDate, birthTime: '10:15', sex, timeZone: ZONE, latitude: 37, longitude: 127 },
    })
    const pair = { a: p('1980-09-05', 'male'), b: p('1984-06-17', 'female') }
    const texts = timeTexts('2009년 5월 9일에 결혼했어요. 계속 살아도 될까요?', [])
    const w = coupleWanted(pair, { now: NOW, sources: SOURCES, texts, evidence: 0 })!
    expect(w).toMatchObject({ dates: ['2009-05-09'], years: [2009], ziwei: { years: [2009] } })
    const today = coupleWanted(pair, { now: NOW, sources: SOURCES, texts })
    expect(today?.ziwei).toBeUndefined()
  })
})

describe('whose today', () => {
  it('counts from the day where the person is now', () => {
    const late = new Date('2026-12-31T03:30:00Z') // 22:30 on the 30th in New York, 12:30 on the 31st in Seoul
    expect(ymdInTz(late, 'America/New_York')).toBe('2026-12-30')
    const days = ['America/New_York', 'Asia/Seoul'].map((timeZone) => {
      const today = ymdInTz(late, timeZone)
      const shown = { ...spansOf(), today, ...calendarSpans(today, { evidence: 0 }) }
      return wantedFor(['100일 뒤에 개업해요. 어때요?'], shown, {
        birthYear: BORN,
        sources: SOURCES,
        evidence: 0,
      })!.counted[0].ymd
    })
    expect(days).toEqual(['2027-04-09', '2027-04-10'])
  })
})

describe('without the evidence option', () => {
  it('brings no Zi Wei rows, no written times and no left-out list', () => {
    for (const { q } of [...SPLIT, ...KINDS]) {
      const w = wanted(q, [], 'today')
      if (!w) continue
      expect(Object.keys(w)).not.toContain('ziwei')
      expect(Object.keys(w)).not.toContain('left')
      expect(wantsNoTable(w)).toBe(
        ![w.years, w.months, w.dates, w.contacts, w.birthdays, w.fast].some((x) => x.length) &&
          !w.eclipses
      )
    }
  })
})
