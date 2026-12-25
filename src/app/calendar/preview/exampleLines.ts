/**
 * The line of the example month that every newcomer reads before the form. It is written for the example
 * alone, one per kind of day: the same words must never come back in the reader's own month, where they
 * would look like a text for everybody (tests/app/calendar/exampleLines.test.ts keeps the tables apart).
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { KindId, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { isGood } from '@/components/calendar/fortune/calendarView'

export const EXAMPLE_LINES: Readonly<Record<KindId | 'any', readonly [en: string, ko: string]>> = {
  date: ['Plan a picnic for two.', '둘이 갈 소풍을 계획하세요.'],
  family: [
    'Ask your grandmother how she met your grandfather.',
    '할머니께 할아버지 얘기를 여쭤보세요.',
  ],
  friends: [
    'Text your old roommate a photo from back then.',
    '옛 룸메이트에게 그때 사진을 보내세요.',
  ],
  work: [
    'Pitch the idea you told only your friends about.',
    '친구들에게만 말한 그 제안을 꺼내세요.',
  ],
  project: ['Record the song you hum in the shower.', '샤워할 때 흥얼거리는 노래를 녹음하세요.'],
  favor: [
    'Ask a neighbor to water your plants this week.',
    '이번 주에 화분에 물 좀 달라고 이웃에게 부탁하세요.',
  ],
  talk: [
    'Tell the waiter the soup was the best in town.',
    '여기 국물이 최고라고 식당에 말해 주세요.',
  ],
  chores: ['Oil the door that has squeaked all year.', '일 년 내내 삐걱거린 문에 기름칠하세요.'],
  paper: ['Return the form that hangs on your fridge.', '냉장고에 붙여 둔 신청서를 내세요.'],
  study: ['Take the free trial class.', '무료 체험 수업을 들어 보세요.'],
  sport: ['Learn to jump rope like a boxer.', '권투 선수처럼 줄넘기를 배워 보세요.'],
  travel: ['Ride a train to its last stop, and back.', '기차 종점까지 갔다가 돌아오세요.'],
  rest: ['Eat dessert first, just once.', '한 번쯤은 디저트부터 드세요.'],
  any: ['Eat lunch at the table with the best view.', '점심은 창밖이 잘 보이는 자리에서 드세요.'],
}

/** The day the card above the form shows: the next good day, or the best one when no good day is left. */
export const peekDay = (month: PlainMonth, todayIso: string) =>
  month.days.find((d) => d.iso >= todayIso && isGood(d)) ??
  (month.best ? month.days.find((d) => d.d === month.best) : undefined) ??
  null

/** The same month with the example's own line on that day. The month itself is shared, so never changed. */
export function withExampleLine(month: PlainMonth, todayIso: string, L: AppLocale): PlainMonth {
  const day = peekDay(month, todayIso)
  const act = day?.acts?.lead === 'do' ? day.acts.do : null
  if (!day?.acts || !act) return month
  const text = EXAMPLE_LINES[act.kind ?? 'any'][L === 'ko' ? 1 : 0]
  const mine = {
    ...day,
    acts: { ...day.acts, do: { ...act, text } },
    note: { ...day.note, lines: day.note.lines.map((l) => l.replace(act.text, text)) },
  }
  return { ...month, days: month.days.map((d) => (d === day ? mine : d)) }
}
