// One made-up shared link of every kind, as the routes store them.
import type { ShareLinkPayload } from '@/lib/tarot/shareLink'

/** 91 ages, 0 to 90, or the days of a month. */
const wave = (n: number) =>
  Array.from({ length: n }, (_, i) => Math.round(50 + 45 * Math.sin((i / n) * 9)))

const card = (name: string, file: string, isReversed = false) => ({
  name,
  image: `/images/tarot/${file}.webp`,
  isReversed,
})

export const SHARED_ROWS = {
  calendar: {
    v: 1,
    kind: 'calendar',
    isKo: false,
    periodLabel: 'December 2026',
    headline: 'My December: 3 good days',
    highlights: [
      'Best day: Fri, Dec 11. A good day to finish things.',
      'Good days: Dec 2, 8, 20',
      'Take it easy: Dec 5, 17',
    ],
    marks: 'ogooeoogoobooooooeoogoooooooooo',
    firstDow: 2,
  },
  day: {
    v: 1,
    kind: 'day',
    isKo: false,
    dateLabel: 'Fri, Dec 11, 2026',
    score: 91,
    tone: 'positive',
    headline: 'A good day to finish things.',
    subline: 'Good for: a task you can finish on your own',
    mark: 'best',
  },
  life: {
    v: 1,
    kind: 'life',
    isKo: false,
    typeName: 'Late bloomer',
    rangeLabel: '1992–2076',
    headline: 'Around 51, the board flips once.',
    subline: 'Past today’s scatter, the flow gathers into one.',
    curve: wave(91),
    axisLabels: ['1992', '2022', '2052', '2082'],
    markerIndex: 34,
    peakIndex: 51,
  },
  report: {
    v: 1,
    kind: 'report',
    isKo: false,
    emoji: '\u{1F333}',
    typeName: 'Balanced · big-swinging Trailblazer',
    oneLiner: 'You see opportunity big. \u{1F52A} It leaks at the finish.',
    resonant: ['Fortune', 'Strength'],
    iljuLine: 'A great tree in the forest, ambitious',
    clash: { category: 'Temperament', saju: 'Wood, growing', astro: 'Earth, solid' },
  },
  tarot: {
    v: 1,
    isKo: false,
    question: 'Should I take the job in another city?',
    spreadTitle: 'Three cards',
    cards: [
      card('The Hermit', '09-hermit'),
      card('Two of Wands', 'wands-02'),
      card('The Star', '17-star', true),
    ],
    keyMessage: 'You have been standing between two doors.',
    body: 'You already know more about this than you admit.',
  },
  compatibility: {
    v: 1,
    kind: 'compatibility',
    isKo: false,
    nameA: 'Mia',
    nameB: 'Leo',
    score: 72,
    grade: 'Strong pull',
    verdict: 'You steady each other without trying.',
    verdictTone: 'aligned',
    headline: 'One brings the fire, the other knows where to put it.',
    inviter: { name: 'Mia', birthDate: '1992-04-08', gender: 'female' },
  },
} satisfies Record<string, ShareLinkPayload>

export type SharedRow = keyof typeof SHARED_ROWS

/** The same kinds with only what the routes ask for. */
export const BARE_ROWS = {
  'bare-calendar': {
    v: 1,
    kind: 'calendar',
    isKo: false,
    periodLabel: 'June 2026',
    headline: 'June: an even month',
  },
  'bare-day': {
    v: 1,
    kind: 'day',
    isKo: false,
    dateLabel: 'Mon, Jun 15',
    score: 50,
    tone: 'mixed',
    headline: 'A quiet day.',
  },
  'bare-life': {
    v: 1,
    kind: 'life',
    isKo: false,
    headline: 'It comes in waves.',
    curve: [40, 60],
  },
  'bare-report': {
    v: 1,
    kind: 'report',
    isKo: false,
    emoji: '',
    typeName: 'Balanced Trailblazer',
    oneLiner: 'You see opportunity big.',
  },
  'bare-tarot': {
    v: 1,
    isKo: false,
    question: 'What now?',
    spreadTitle: 'One card',
    cards: [card('The Star', '17-star')],
    keyMessage: '',
  },
} satisfies Record<string, ShareLinkPayload>

/** One of the two is under 18, which is why the link has no score and nothing about love in it. */
export const FRIENDS_ROW: ShareLinkPayload & { friends: true } = {
  v: 1,
  kind: 'compatibility',
  isKo: false,
  friends: true,
  nameA: 'Leo',
  nameB: 'Ava',
  verdict: 'Two of a kind. You get each other without many words.',
  verdictTone: 'neutral',
  headline: 'Leo is like the sun, and Ava is like a candle.',
  inviter: { name: 'A', birthDate: '1984-08-17', gender: 'male' },
}

/** Days and a month sent since the thirteen kinds of days: the link keeps the kind and the name of the day. */
export const KIND_ROWS = {
  'kind-day': {
    ...SHARED_ROWS.day,
    mark: 'good',
    headline: 'Invite someone for coffee after work.',
    subline: 'Leave the long form for later.',
    act: { kind: 'date', side: 'do', title: 'Good day for a date' },
  },
  'kind-cloud': {
    ...SHARED_ROWS.day,
    mark: 'easy',
    headline: 'Keep the big favor for another day.',
    subline: undefined,
    act: { kind: 'favor', side: 'leave', title: 'Favors: another day' },
  },
  'kind-rest': {
    ...SHARED_ROWS.day,
    mark: 'easy',
    headline: 'Watch a film you know already.',
    act: { kind: 'rest', side: 'do', title: 'A day to rest' },
  },
  'kind-school': {
    ...SHARED_ROWS.day,
    mark: 'best',
    headline: 'Hand in the project.',
    act: { kind: 'work', side: 'do', title: 'Best day for school', young: true },
  },
  'kind-any': {
    ...SHARED_ROWS.day,
    mark: 'good',
    headline: 'Do the thing you have put off.',
    act: { kind: 'any', side: 'do', title: 'A good day' },
  },
  'kind-month': {
    ...SHARED_ROWS.calendar,
    best: { kind: 'travel', side: 'do', title: 'Best day for a trip' },
  },
} satisfies Record<string, ShareLinkPayload>
