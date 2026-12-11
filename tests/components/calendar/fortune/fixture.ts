/**
 * 쉬운 달력 화면 테스트용 합성 PlainMonth — 엔진 없이 표시 · 문장 모양만 흉내 낸다.
 * (엔진 출력 자체는 tests/lib/calendar-engine/plain/buildPlainMonth.real.node.test.ts 가 잠근다.)
 */
import type {
  DayKind,
  PlainCalendarModel,
  PlainDay,
  PlainMonth,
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

function day(ym: string, d: number, k: DayKind, monthName: string): PlainDay {
  const iso = `${ym}-${String(d).padStart(2, '0')}`
  return {
    d,
    iso,
    k,
    lean: k === 'mixed' ? (d % 2 ? 'bright' : 'slow') : null,
    score: k === 'best' ? 90 : k === 'good' ? 70 + (d % 7) : k === 'easy' ? 20 : 50,
    line: `Your saju and astrology both bring up work today: tasks tend to move (day ${d}).`,
    caption:
      "Saju: today's Snake pulls against your birth-year Pig · Astrology: Moon in step with your career point",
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
      cross: [`In your saju: today's Earth feeds your core Metal (day ${d}).`],
      crossSky: d % 2 === 0,
      grade: [
        `Graded on a curve: one of your better days in ${monthName}.`,
        'The grade comes mostly from your saju; astrology adds a little.',
      ],
      theme: ["Most of the Good for and Try not to ideas come from today's saju theme."],
      background: [
        { label: 'This year', text: 'Responsibility and reputation. It asks a bit more of you.' },
      ],
      notes: [],
      details: [{ label: 'Day pillar', text: '戊辰 (mujin) · Earth Dragon' }],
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

export function makeMonth(
  ym: string,
  opts: { best?: number | null; allEasy?: boolean } = {}
): PlainMonth {
  const [y, m] = ym.split('-').map(Number)
  const len = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const name = MONTHS[m - 1]
  const best = opts.best === undefined ? 20 : opts.best
  const days = Array.from({ length: len }, (_, i) => {
    const d = i + 1
    const k: DayKind = opts.allEasy ? 'easy' : d === best ? 'best' : PATTERN[i % PATTERN.length]
    return day(ym, d, k, name)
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
    details: [{ label: 'Month pillar', text: '庚子 (gyeongja)' }],
  }
}

export function makeModel(over: Partial<PlainCalendarModel> = {}): PlainCalendarModel {
  return {
    locale: 'en',
    todayIso: '2026-12-11',
    timeZone: 'Asia/Seoul',
    zone: 'Seoul',
    timeUnknown: false,
    sample: false,
    who: 'Feb 9, 1995 · 6:40 AM · Seoul',
    months: [makeMonth('2026-12')],
    minYm: '2025-12',
    maxYm: '2027-12',
    ...over,
  }
}
