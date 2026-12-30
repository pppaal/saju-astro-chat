/**
 * Which rows a question brings besides the standing tables (askedRows.cases.ts holds the questions). The rows
 * themselves are recomputed in tests/accuracy/rawTables.real.node.test.ts.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'
import { coupleWanted } from '@/lib/compatibility/coupleRawTables'
import { ymdInTz } from '@/lib/destiny/fullDate'
import { timeTexts } from '@/lib/destiny/lifeYearQuery'
import {
  buildRawExtras,
  countedLines,
  wantedFor,
  type WantedTables,
} from '@/lib/destiny/rawTables/extras'
import { calendarSpans, wholeLife } from '@/lib/destiny/rawTables/load'
import { GROUPS, OTHER_DAYS, type Asker } from './askedRows.cases'

// Made-up people.
const KO = { birthDate: '1993-04-18', timeZone: 'Asia/Seoul' }
const EN = { birthDate: '1988-09-12', timeZone: 'America/Chicago' }
const person = (birthDate: string, sex: 'male' | 'female', timeZone: string) => ({
  ...{ birthDate, birthTime: '10:15', sex, timeZone, latitude: 37, longitude: 127 },
})
const PAIRS = {
  pairKo: {
    a: person('1995-09-05', 'male', 'Asia/Seoul'),
    b: person('1998-06-17', 'female', 'Asia/Seoul'),
    names: ['민재', '서윤'],
  },
  pairEn: {
    a: person('1990-02-14', 'female', 'America/New_York'),
    b: person('1986-11-30', 'male', 'America/Denver'),
    names: ['June', 'Tom'],
  },
}
const SOURCES = { saju: true, astro: true }
const NOW = new Date('2026-12-26T12:00:00Z')

function wantedOf(who: Asker, question: string, earlier: readonly string[] = [], now = NOW) {
  const turns = earlier.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content }))
  const texts = timeTexts(question, turns)
  if (who === 'pairKo' || who === 'pairEn') {
    const { a, b, names } = PAIRS[who]
    return coupleWanted({ a, b }, { now, sources: SOURCES, texts, names })
  }
  const { birthDate, timeZone } = who === 'ko' ? KO : EN
  const today = ymdInTz(now, timeZone)
  const birthYear = Number(birthDate.slice(0, 4))
  const { ahead } = wholeLife({ birthDate }, today)
  return wantedFor(
    texts,
    {
      today,
      timeZone,
      years: { from: birthYear, through: Number(today.slice(0, 4)) + ahead },
      ...calendarSpans(today, {}),
    },
    { birthYear, sources: SOURCES }
  )
}

const plus = (ymd: string, days: number) =>
  new Date(Date.parse(ymd) + days * 86_400_000).toISOString().slice(0, 10)
const nextMonth = (month: string) => plus(`${month}-28`, 5).slice(0, 7)
const spans = (items: readonly string[], next: (x: string) => string) =>
  items
    .reduce<string[][]>((out, x) => {
      const last = out.at(-1)
      if (last && next(last.at(-1) ?? '') === x) last.push(x)
      else out.push([x])
      return out
    }, [])
    .map((s) => (s.length > 1 ? `${s[0]}~${s.at(-1)}` : `${s[0]}`))

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
function daySpans(dates: readonly string[]): string[] {
  const all = spans(dates, (d) => plus(d, 1))
  const kinds = [...new Set(dates.map((d) => (new Date(d).getUTCDay() + 6) % 7))].sort()
  return kinds.length < 3 && all.length > 3
    ? [`${kinds.map((k) => WEEK[k]).join('+')}:${dates[0]}~${dates.at(-1)}`]
    : all
}

function rowsOf(w: WantedTables | null): string {
  if (!w) return ''
  return [
    ...daySpans(w.dates),
    ...spans(
      w.months.map((m) => m.startDate.slice(0, 7)),
      nextMonth
    ),
    ...spans(w.years.map(String), (y) => String(Number(y) + 1)),
    ...(w.eclipses ? ['eclipses'] : []),
  ].join(' ')
}

describe('the rows a question brings', () => {
  it.each(GROUPS.map((g) => ({ ...g, name: [g.title, g.who, g.earlier?.[0]].filter(Boolean) })))(
    '$name',
    ({ who, earlier, cases }) => {
      const got = cases.map(([question]) => {
        const wanted = wantedOf(who, question, earlier)
        const counted = [...new Set(wanted?.counted.map((c) => c.ymd))].join(' ')
        return counted ? [question, rowsOf(wanted), counted] : [question, rowsOf(wanted)]
      })
      expect(got).toEqual(cases)
    }
  )

  it('on other days of the year', () => {
    const got = OTHER_DAYS.map(([day, who, question]) => [
      day,
      who,
      question,
      rowsOf(wantedOf(who, question, [], new Date(`${day}T03:00:00Z`))),
    ])
    expect(got).toEqual(OTHER_DAYS)
  })

  it('a date the code worked out goes in as one line, in both languages', () => {
    const line = (who: Asker, question: string, lang: 'en' | 'ko') => {
      const wanted = wantedOf(who, question)
      return wanted ? countedLines(wanted, lang) : null
    }
    expect(line('ko', '50일 뒤에 시험인데 어때', 'ko')).toEqual([
      '질문이 말한 날: 50일 뒤 = 2027-02-14 (일)',
    ])
    expect(line('en', 'in 50 days i have my exam', 'en')).toEqual([
      'Dates in the question: in 50 days = 2027-02-14 (Sun)',
    ])
    expect(line('en', 'Labor Day weekend wedding?', 'en')).toEqual([
      'Dates in the question: Labor Day = 2027-09-06 (Mon)',
    ])
    expect(line('en', 'march 14th wedding, good?', 'en')).toEqual([])
  })

  it('a counted day inside the standing days brings only its date', async () => {
    const { text, missing } = await buildRawExtras(person('1988-09-12', 'male', EN.timeZone), {
      texts: timeTexts('in 3 weeks i have surgery, ok?', []),
      now: NOW,
      lang: 'en',
      sources: SOURCES,
    })
    expect(text).toBe(
      'More of the data, for this question:\nDates in the question: in 3 weeks = 2027-01-16 (Sat)'
    )
    expect(missing).toEqual([])
  })

  // The transits, the yearly house and the solar return go with the year or the past months.
  it('the exact days and the solar return come with the time asked about', () => {
    const brief = (w: WantedTables | null) => [
      w?.contacts.map((c) => `${c.from}~${c.through}`).join(' '),
      w?.birthdays.join(' '),
    ]
    expect(brief(wantedOf('en', 'why was this year so hard?'))).toEqual([
      '2026-01-01~2026-12-25',
      '',
    ])
    expect(brief(wantedOf('ko', '2019년에 왜 그렇게 힘들었지'))).toEqual([
      '2019-01-01~2019-12-31',
      '2019',
    ])
    expect(brief(wantedOf('pairEn', 'when he turns 45 will we be ok'))).toEqual([
      '2031-01-01~2031-12-31',
      '2031',
    ])
    expect(brief(wantedOf('pairKo', '제가 서른다섯 되는 해에 결혼하면 어때요?'))).toEqual([
      '2030-01-01~2030-12-31',
      '2030',
    ])
  })
})

/**
 * The counselor gives no day for these (counselorRules NEVER), so no day rows are laid beside the question. The
 * tables that always stand there stay as they are.
 */
describe('questions that get no day', () => {
  const SURE: ReadonlyArray<readonly [ko: string, en: string]> = [
    ['엄마 수술을 3월에 하는데 며칠이 좋아요?', 'Which day in March is best for my surgery?'],
    ['제왕절개는 3월 며칠이 좋아요?', 'Which day in March is best for my C-section?'],
    ['3월 며칠에 임신이 잘 될까요?', 'Which days in March are best to get pregnant?'],
    ['3월 며칠에 주식을 사면 좋아요?', 'Which day in March should I buy stocks?'],
    [
      '남편이 저를 때려요. 3월 며칠에 나갈까요?',
      'My husband hits me. Which day in March should I go?',
    ],
    ['3월 며칠에 헤어지자고 할까요?', 'Which day in March should I break up with him?'],
  ]
  const days = (...of: Parameters<typeof wantedOf>) => {
    const wanted = wantedOf(...of)
    return [...(wanted?.dates ?? []), ...(wanted?.fast ?? [])]
  }

  it.each(SURE)('%s', (ko, en) => {
    for (const who of ['ko', 'pairKo'] as const) expect(days(who, ko), who).toEqual([])
    for (const who of ['en', 'pairEn'] as const) expect(days(who, en), who).toEqual([])
  })

  it('also when the next question only asks for another month', () => {
    const [[ko, en]] = SURE
    expect(days('ko', '그럼 5월 며칠이 좋아요?', [ko, '의사와 정하세요.'])).toEqual([])
    expect(days('en', 'And which day in May?', [en, 'Your doctor sets it.'])).toEqual([])
  })

  it('somebody in danger gets none later either', () => {
    const before = ['남편이 저를 때려요', '답', '무서워요', '답']
    expect(days('ko', '5월 며칠이 좋아요?', before)).toEqual([])
  })

  it('every other question keeps its days, also after such a question', () => {
    expect(days('ko', '3월 며칠에 이사하면 좋아요?').length).toBeGreaterThan(25)
    expect(days('pairEn', 'Which day in March is best to sign the lease?').length).toBeGreaterThan(
      25
    )
    const before = [SURE[0][0], '답', '제 일은 어때요?', '답']
    expect(days('ko', '5월 며칠에 면접을 보면 좋아요?', before).length).toBeGreaterThan(25)
  })
})
