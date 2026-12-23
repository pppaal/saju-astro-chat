/** What the birthday check on the hub says. A file of its own, because it travels to the browser. */
import { ANIMAL_NAMES, withArticle } from '../animals'
import type { Locale } from '../format'
import type { YearAnimal } from '../types'

export interface CheckWords {
  title: string
  lead: string
  year: string
  month: string
  day: string
  pick: string
  january: string
  february: string
  later: string
  wrongYear: (first: number, last: number) => string
  shortYear: string
  /** One animal, whichever calendar counts. */
  sure: (animal: YearAnimal) => string
  likely: (animal: YearAnimal) => string
  depends: string
  allAgree: string
  /** What a plain list of years would have said. */
  listSays: (animal: YearAnimal) => string
  addDay: (before: YearAnimal) => string
  saju: string
  china: string
  korea: string
  startsOn: (day: string) => string
  hourDecides: (before: YearAnimal, after: YearAnimal) => string
  /** Only for a birthday on one of the days when a saju year can begin. */
  abroad: string
  open: (animal: YearAnimal, year: number) => string
  /** The way to the table of twelve, where this animal then sits. */
  seat: string
}

const en = (animal: YearAnimal) => ANIMAL_NAMES[animal].en
const ko = (animal: YearAnimal) => ANIMAL_NAMES[animal].ko

export const CHECK: Record<Locale, CheckWords> = {
  en: {
    title: 'Which animal are you?',
    lead: 'Type the year you were born. If your birthday is in January or February, add the day, because that’s where lists go wrong.',
    year: 'Birth year',
    month: 'Month',
    day: 'Day',
    pick: 'Pick one',
    january: 'January',
    february: 'February',
    later: 'Any other',
    wrongYear: (first, last) => `Type a year from ${first} to ${last}.`,
    shortYear: 'Type all four digits, like 1992.',
    sure: (animal) => `You’re ${withArticle(animal)}`,
    likely: (animal) => `Most likely ${withArticle(animal)}`,
    depends: 'It depends on the calendar',
    allAgree: 'Every calendar agrees.',
    listSays: (animal) => `A plain list of years would tell you ${en(animal)}.`,
    addDay: (before) =>
      `Born in January or February? Pick the month and the day above, because you may be ${withArticle(before)}.`,
    saju: 'Saju',
    china: 'US and China',
    korea: 'Korea',
    startsOn: (day) => `the year began on ${day}`,
    hourDecides: (before, after) =>
      `The saju year began on the very day you were born. Before that moment you’re ${withArticle(before)}, after it ${withArticle(after)}. The minute stands on the ${en(after)}’s page.`,
    abroad:
      'This is for births in the US. Elsewhere the clock showed another hour when the saju year began, sometimes the next day.',
    open: (animal, year) => `The ${en(animal)} in ${year}`,
    seat: 'Take your seat at the table of twelve',
  },
  ko: {
    title: '나는 무슨 띠일까요?',
    lead: '태어난 해를 적으세요. 생일이 1월이나 2월이면 날짜도 더하세요. 띠 표가 틀리는 것은 바로 그때예요.',
    year: '태어난 해',
    month: '달',
    day: '날',
    pick: '고르기',
    january: '1월',
    february: '2월',
    later: '다른 달',
    wrongYear: (first, last) => `${first}년부터 ${last}년 사이의 해를 적으세요.`,
    shortYear: '1992처럼 네 자리를 모두 적으세요.',
    sure: (animal) => `${ko(animal)}예요`,
    likely: (animal) => `아마 ${ko(animal)}예요`,
    depends: '달력에 따라 달라요',
    allAgree: '어느 달력으로 세어도 같아요.',
    listSays: (animal) => `연도만 적은 띠 표에는 ${ko(animal)}로 나와요.`,
    addDay: (before) =>
      `1월이나 2월에 태어났나요? ${ko(before)}일 수도 있으니 위에서 달과 날을 고르세요.`,
    saju: '사주',
    china: '미국과 중국',
    korea: '한국',
    startsOn: (day) => `${day}에 해가 시작됐어요`,
    hourDecides: (before, after) =>
      `태어난 바로 그날 사주의 해가 바뀌었어요. 그 시각 전이면 ${ko(before)}, 뒤면 ${ko(after)}예요. 몇 시 몇 분인지는 ${ko(after)} 글에 있어요.`,
    abroad:
      '미국에서 태어났을 때의 답이에요. 다른 나라의 시계로는 사주의 해가 시작된 시각이 다르고, 다음 날일 때도 있어요.',
    open: (animal, year) => `${year}년 ${ko(animal)}`,
    seat: '열두 띠 자리에 앉기',
  },
}
