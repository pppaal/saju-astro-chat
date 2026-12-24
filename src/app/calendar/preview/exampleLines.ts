/**
 * The line of the example month that every newcomer reads before the form. It is written for the example
 * alone, one per part of life: the same words must never come back in the reader's own month, where they
 * would look like a text for everybody (tests/app/calendar/exampleLines.test.ts keeps the tables apart).
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { ActTopic } from '@/lib/calendar-engine/plain/dayActWords'
import type { PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { isGood } from '@/components/calendar/fortune/calendarView'

export const EXAMPLE_LINES: Readonly<Record<ActTopic, readonly [en: string, ko: string]>> = {
  work: [
    'Pitch the idea you told only your friends about.',
    '친구들에게만 말한 그 제안을 꺼내세요.',
  ],
  people: ['Plan a picnic for two.', '둘이 갈 소풍을 계획하세요.'],
  home: [
    'Ask your grandmother how she met your grandfather.',
    '할머니께 할아버지 얘기를 여쭤보세요.',
  ],
  making: ['Record the song you hum in the shower.', '샤워할 때 흥얼거리는 노래를 녹음하세요.'],
  help: [
    'Borrow a neighbor’s ladder, and the neighbor too.',
    '이웃의 사다리를 빌리고, 이웃도 부르세요.',
  ],
  things: ['Assemble the shelf that’s still in its box.', '아직 상자에 든 선반을 조립하세요.'],
  duty: ['Return the book you borrowed last summer.', '지난여름에 빌린 책을 돌려주세요.'],
  learn: ['Take the free trial class.', '무료 체험 수업을 들어 보세요.'],
  friends: [
    'Text your old roommate a photo from back then.',
    '옛 룸메이트에게 그때 사진을 보내세요.',
  ],
  talk: [
    'Tell the waiter the soup was the best in town.',
    '여기 국물이 최고라고 식당에 말해 주세요.',
  ],
  small: ['Eat dessert first, just once.', '한 번쯤은 디저트부터 드세요.'],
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
  const text = EXAMPLE_LINES[act.topic][L === 'ko' ? 1 : 0]
  const mine = {
    ...day,
    acts: { ...day.acts, do: { ...act, text } },
    note: { ...day.note, lines: day.note.lines.map((l) => l.replace(act.text, text)) },
  }
  return { ...month, days: month.days.map((d) => (d === day ? mine : d)) }
}
