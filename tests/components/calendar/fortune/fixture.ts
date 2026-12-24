/**
 * 쉬운 달력 화면 테스트용 합성 PlainMonth — 엔진 없이 표시 · 문장 모양만 흉내 낸다.
 * (엔진 출력 자체는 tests/lib/calendar-engine/plain/buildPlainMonth.real.node.test.ts 가 잠근다.)
 */
import type {
  DayActs,
  DayKind,
  MonthKey,
  PlainCalendarModel,
  PlainDay,
  PlainEvidence,
  PlainMonth,
  PlainReason,
} from '@/lib/calendar-engine/plain/plainTypes'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
/** 12월 1일부터의 표시 — 31칸. 20일이 최고의 날. */
const PATTERN: DayKind[] = ['good', 'mixed', 'ordinary', 'easy', 'good', 'ordinary', 'mixed']

const STEM: PlainReason = {
  key: 'stem',
  system: 'saju',
  text: 'Earth day feeds your core Metal',
  long: 'Earth day feeds your core Metal',
  tag: { size: 'big', dir: 'lift' },
  lift: 9.2,
  pull: 0,
  mean: "Earth helps your chart, and it sets the day's theme: learning and support from others.",
}
const RUB: PlainReason = {
  key: 'rel:辰|year|b',
  system: 'saju',
  text: 'Dragon day rubs against your birth-year Pig (home and family)',
  long: 'Dragon day rubs against your birth-year Pig (home and family)',
  tag: { size: 'medium', dir: 'pull' },
  lift: 0,
  pull: 3,
}
const MOON: PlainReason = {
  key: 'astro:Moon △ Venus',
  system: 'astrology',
  text: 'Moon in harmony with your birth Venus',
  long: 'Moon in harmony with your birth Venus',
  tag: { size: 'small', dir: 'lift' },
  lift: 2.4,
  pull: 0,
  when: 'around 1:20 pm',
  mean: 'Your Venus stands for love and the people you like.',
}

/** 짝수 날엔 점성 한 줄이 점수에 들고, 홀수 날엔 '점성에서 센 게 없다'. */
function evidence(d: number, k: DayKind): PlainEvidence {
  const sky = d % 2 === 0
  const verdict: PlainEvidence['verdict'] =
    k === 'good' || k === 'best'
      ? 'lifts'
      : k === 'easy'
        ? 'pulls'
        : k === 'mixed'
          ? 'swing'
          : 'even'
  return {
    verdict,
    ...(k === 'mixed' ? { verdictSub: 'pullsBigger' as const } : {}),
    balance: { lift: 11.6, pull: 3 },
    saju: [STEM, RUB],
    astro: sky ? MOON : null,
    ...(sky ? {} : { astroNone: 'small' as const }),
    share: sky
      ? { sajuParts: 9, text: 'About 9 of 10 parts saju, 1 part astrology.' }
      : { sajuParts: 10, text: 'All 10 parts from saju.' },
    because: sky
      ? {
          text: "In saju, the day's Earth feeding your core Metal is a big lift; the Moon in harmony with your Venus adds a small lift.",
          // 압축 달력이 보이는 한 문장(엔진 becauseShortWords 꼴) — text 는 .ics · 상담 넘김용 그대로.
          short:
            "In saju, the day's Earth feeding your core Metal is a big lift; in astrology, the Moon in harmony with your Venus adds a small lift.",
          saju: 0,
          astro: true,
        }
      : {
          text: "In saju, the day's Earth feeding your core Metal is a big lift; the planets add too little to count.",
          short: "In saju, the day's Earth feeding your core Metal is a big lift.",
          saju: 0,
          astro: false,
        },
    groups: [
      { ...STEM, ways: "Counted 3 ways: the day's theme, the day's Earth, a support pattern." },
      RUB,
      ...(sky ? [MOON] : []),
    ],
    agree: [
      'Saju lands on home and family; the astrology that counted lands on love and people. The two often point at different parts of life.',
    ],
    also: ['The Moon at odds with your birth Uranus around 1:35 am'],
  }
}

function day(ym: string, d: number, k: DayKind, monthName: string): PlainDay {
  const iso = `${ym}-${String(d).padStart(2, '0')}`
  return {
    d,
    iso,
    k,
    score: k === 'best' ? 90 : k === 'good' ? 70 + (d % 7) : k === 'easy' ? 20 : 50,
    // 엔진 줄(.ics · 공유 · 상담 넘김) 그대로 — 화면은 lineParts.rest 만 그린다('both bring up' 틀은 보이지 않는다).
    line: `Your saju and astrology both bring up work today: tasks tend to move (day ${d}).`,
    lineParts: { area: 'work', rest: `Tasks tend to move (day ${d}).` },
    ev: evidence(d, k),
    good: [
      {
        t: d % 2 ? 'Bringing peers onto your side' : 'A task you can finish on your own',
        g: d % 2 ? 'people' : 'work',
        band: false,
      },
      { t: 'Checking the details carefully', g: 'work', band: false },
      { t: "Building on what's already working", g: 'work', band: true },
    ],
    tryNot: ['Skim what needs a close read', 'Lean on others for every choice'],
    tip: 'A good stretch for taking in and learning.',
    hours: d % 3 === 0 ? '7:30 am – 11:30 am' : null,
    why: {
      // 엔진 등급 문장 꼴(종류마다) — 화면 등급 줄은 표시가 있는 날만 이 첫 문장을 쓴다.
      grade: [
        k === 'good' || k === 'best'
          ? `Graded on a curve: one of your better days in ${monthName}.`
          : k === 'easy'
            ? `Graded on a curve: one of your slower days in ${monthName}. Lighter plans fit best.`
            : `Graded on a curve: an in-between day for you in ${monthName}.`,
      ],
      theme: ["Most of the Good for and Try not to ideas come from today's saju theme."],
      background: [
        { label: 'This year', text: 'Responsibility and reputation. It asks a bit more of you.' },
      ],
      notes: [],
      details: [
        { label: 'Day pillar', text: 'Yang Earth Dragon' },
        {
          label: 'Saju · big lift',
          head: 'Earth day feeds your core Metal',
          text: 'Day stem Yang Earth · your core element Metal · Earth feeds Metal (producing cycle)',
          key: 'stem',
        },
        {
          label: 'Saju · medium pull',
          head: 'Dragon day rubs against your birth-year Pig',
          text: 'Dragon (day) and Pig (your birth year): a resentment pair',
          key: 'rel:辰|year|b',
        },
        ...(d % 2 === 0
          ? [
              {
                label: 'Astrology · small lift',
                head: 'Moon in harmony with your birth Venus',
                text: 'Moon trine your birth Venus · exact at 1:20 pm Seoul time (04:20 UTC)',
                key: 'astro:Moon △ Venus',
              },
            ]
          : []),
      ],
    },
    note: {
      title: 'Good day · DestinyPal',
      lines: [
        `Good day, compared with your other days in ${monthName}.`,
        'A reading is a tendency, not a promise.',
      ],
    },
    ask: `What is ${monthName.slice(0, 3)} ${d} good for, in my chart?`,
  }
}

/** 할 일 하나 · 그만둘 일 하나 — dayActs 의 꼴(진짜 글은 dayActs.real.node.test.ts 가 잠근다). */
export function actsOf(d: number, k: DayKind): DayActs {
  const lead = k === 'easy' || k === 'ordinary' ? 'leave' : 'do'
  const marked = k === 'good' || k === 'best' || k === 'easy'
  return {
    lead,
    do: {
      text: `Ask for the big favor (day ${d}).`,
      why:
        lead === 'do'
          ? 'It’s a Rooster day. The Rooster is one of your two helper animals.'
          : 'The Rooster is one of your two helper animals.',
      ...(lead === 'do' ? { short: 'The Rooster is one of your two helper animals.' } : {}),
      topic: 'help',
    },
    leave: {
      text: `No work talk at the table (day ${d}).`,
      why:
        lead === 'leave'
          ? 'It’s a Rooster day. Your work sign is the Rabbit, and those two are opposites.'
          : 'Your work sign is the Rabbit, and Rooster and Rabbit are opposites.',
      ...(lead === 'leave'
        ? { short: 'Your work sign is the Rabbit, and Rooster and Rabbit are opposites.' }
        : {}),
      topic: 'work',
    },
    mark: !marked
      ? null
      : k === 'easy'
        ? 'It’s a Fire Rooster day. 5 of the 8 parts of your birth chart are Wood or Fire already.'
        : 'It’s an Earth Rooster day. 5 of the 8 parts of your birth chart are Wood or Fire, and Earth balances them.',
    name: 'Earth Rooster day',
  }
}
export const KEY: MonthKey = {
  who: {
    text: 'In Korean astrology you were born on a Fire day. Earth and Metal days suit you best.',
  },
  under: 'All 6 good days are Earth or Metal days.',
  signs: [
    { part: 'Family', animal: 'Dog', from: 'birth year' },
    { part: 'Work', animal: 'Rabbit', from: 'birth month' },
    { part: 'Close people', animal: 'Rooster', from: 'birth day' },
    { part: 'Projects', animal: 'Goat', from: 'birth hour' },
  ],
  helpers: ['Pig', 'Rooster'],
}

export function makeMonth(
  ym: string,
  /** acts: 할 일 · 그만둘 일이 있는 새 행(없으면 옛 캐시 행 — 화면이 예전 글로 되돌아간다). */
  opts: { best?: number | null; allEasy?: boolean; acts?: boolean } = {}
): PlainMonth {
  const [y, m] = ym.split('-').map(Number)
  const len = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const name = MONTHS[m - 1]
  const best = opts.best === undefined ? 20 : opts.best
  const days = Array.from({ length: len }, (_, i) => {
    const d = i + 1
    const k: DayKind = opts.allEasy ? 'easy' : d === best ? 'best' : PATTERN[i % PATTERN.length]
    return { ...day(ym, d, k, name), ...(opts.acts ? { acts: actsOf(d, k) } : {}) }
  })
  const n = (k: DayKind) => days.filter((x) => x.k === k).length
  return {
    ym,
    y,
    m,
    len,
    firstDow: new Date(Date.UTC(y, m - 1, 1)).getUTCDay(),
    name,
    counts: {
      good: n('good') + n('best'),
      mixed: n('mixed'),
      ordinary: n('ordinary'),
      easy: n('easy'),
    },
    best: opts.allEasy ? null : best,
    segs: [
      { from: 1, to: 6, label: `${name.slice(0, 3)} 1–6`, theme: 'learning and alone time' },
      { from: 7, to: len, label: `From ${name.slice(0, 3)} 7`, theme: 'competition and drive' },
    ],
    shift: {
      d: 7,
      text: `The theme follows the 24 seasonal markers that saju uses for its months. A new saju month starts on ${name.slice(0, 3)} 7 (Major Snow).`,
    },
    events: [
      {
        d: 7,
        kind: 'season',
        label: 'Season shift',
        text: 'Season shift: a new saju month starts (Major Snow).',
      },
      { d: 9, kind: 'new', label: 'New moon', text: 'New moon at 9:52 am (Seoul time)' },
      { d: 24, kind: 'full', label: 'Full moon', text: 'Full moon at 10:28 am (Seoul time)' },
      { d: 25, kind: 'holiday', label: 'Christmas', text: 'Christmas Day · US public holiday' },
    ].filter((e) => e.d <= len) as PlainMonth['events'],
    days,
    background: [
      { label: 'This year', text: 'Responsibility and reputation. It asks a bit more of you.' },
    ],
    details: [{ label: 'Saju month', text: 'Yang Metal Rat' }],
    chart: {
      rows: [
        {
          label: 'Saju',
          text: "core element Metal (that's you) · birth-year Pig (home and family) · birth-month Tiger (work).",
        },
        { label: 'Helps your chart', text: 'Earth.' },
        { label: 'Astrology', text: 'Sun in Aquarius · Moon in Gemini · rising sign Aquarius.' },
      ],
      note: 'Read from Feb 9, 1995, 6:40 AM, Seoul. These stay the same every day; each reason names the part of your chart it touches.',
    },
    ...(opts.acts ? { key: KEY } : {}),
  }
}

/** 서울에서 태어나 지금 로스앤젤레스에 있는 사람 — 하루는 LA 시계(date basis 'here'). */
export function makeLaViewerModel(over: Partial<PlainCalendarModel> = {}): PlainCalendarModel {
  return makeModel({
    timeZone: 'America/Los_Angeles',
    zone: 'Los Angeles',
    todayIso: '2026-12-10',
    dayBasis: {
      basis: 'here',
      role: 'here',
      birthZone: 'Asia/Seoul',
      birthCity: 'Seoul',
      hereZone: 'America/Los_Angeles',
      hereCity: 'Los Angeles',
      hereInput: 'America/Los_Angeles',
      canSwitch: true,
    },
    ...over,
  })
}

export function makeModel(over: Partial<PlainCalendarModel> = {}): PlainCalendarModel {
  return {
    locale: 'en',
    todayIso: '2026-12-11',
    timeZone: 'Asia/Seoul',
    zone: 'Seoul',
    // 태어난 곳에서 보는 사람 — 바꿀 시계가 없다(예전 화면 그대로).
    dayBasis: {
      basis: 'here',
      role: 'born',
      birthZone: 'Asia/Seoul',
      birthCity: 'Seoul',
      hereZone: 'Asia/Seoul',
      hereCity: 'Seoul',
      hereInput: 'Asia/Seoul',
      canSwitch: false,
    },
    timeUnknown: false,
    balanceStable: true,
    sample: false,
    who: 'Feb 9, 1995 · 6:40 AM · Seoul',
    // 1995-02-09 는 설(1월 31일) 뒤 — 돼지띠. 화면 풀이가 'your zodiac animal (Pig)' 를 쓴다.
    lunarYearAnimal: 'Pig',
    months: [makeMonth('2026-12')],
    minYm: '2025-12',
    maxYm: '2027-12',
    // 예시 달은 서버처럼 'Sample · …' 를 앞에 단다(sampleWhoLine).
    ...(over.sample ? { who: 'Sample · Feb 9, 1995 · 6:40 AM' } : {}),
    ...over,
  }
}
