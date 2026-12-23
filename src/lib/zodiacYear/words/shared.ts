/** What reads the same on all twelve animal pages, filled from the facts. Kept short: every line here is no news. */
import type { SajuElement } from '@/lib/saju/elementBridge'
import type { DailyRelation } from '@/lib/fortune/zodiacDaily'
import { ANIMAL_KO, ANIMAL_NAMES, withArticle } from '../animals'
import type { Locale } from '../format'
import type { MonthKind, PairTone, Samjae, SourceLink, YearAnimal } from '../types'

export interface SharedWords {
  title: (animal: YearAnimal, year: number) => string
  h1: (animal: YearAnimal, year: number, yearAnimal: YearAnimal) => string
  /** Near the top of every page: most people know the twelve by their Chinese name. */
  sameAnimals: string
  checked: (day: string) => string
  best: (months: string) => string
  easy: (month: string) => string
  parts: {
    theYear: (animal: YearAnimal, year: number, own: boolean) => string
    months: (animal: YearAnimal) => string
    days: string
    birthdays: (animal: YearAnimal) => string
    samjae: (samjae: Samjae) => string
    limits: string
    sources: string
    more: (animal: YearAnimal) => string
  }
  kinds: Record<MonthKind, string>
  /** Only the month acts, never its animal: this could be read out at a table where both sit. */
  reason: (relation: DailyRelation, monthAnimal: YearAnimal) => string
  monthNote: string
  dayRule: string
  goEasy: string
  dayOf: (animal: YearAnimal) => string
  ranges: (before: YearAnimal) => string
  yearName: (element: SajuElement, animal: YearAnimal) => string
  turns: (age: number) => string
  inKorea: (range: string) => string
  sajuFrom: (day: string, time: string) => string
  inLosAngeles: (day: string, time: string) => string
  /** Opens the story of the birthday on the border. */
  bornOn: (day: string) => string
  samjae: (samjae: Samjae, year: number) => string
  limits: (animal: YearAnimal) => string
  calendar: string
  sources: (day: string) => string
  today: (animal: YearAnimal) => string
  pair: (animal: YearAnimal, other: YearAnimal) => string
  tones: Record<PairTone, string>
  alsoSheep: string
  table: string
  /** When the year is over and the next one isn't written yet. */
  ended: (year: number, animal: YearAnimal, day: string) => string
}

const en = (animal: YearAnimal) => ANIMAL_NAMES[animal].en
const ko = (animal: YearAnimal) => ANIMAL_NAMES[animal].ko
const own = (animal: YearAnimal) => ANIMAL_KO[animal]

const ELEMENTS: Record<SajuElement, { en: string; ko: string }> = {
  wood: { en: 'Wood', ko: '나무' },
  fire: { en: 'Fire', ko: '불' },
  earth: { en: 'Earth', ko: '흙' },
  metal: { en: 'Metal', ko: '쇠' },
  water: { en: 'Water', ko: '물' },
}

const REASONS_EN: Record<DailyRelation, (month: string) => string> = {
  yukhap: (m) => `The ${m} is your fixed partner.`,
  samhap: (m) => `The ${m} is in your trio.`,
  'seng-in': (m) => `The ${m}’s month feeds you.`,
  same: () => 'Your own month.',
  bihwa: (m) => `The ${m}’s month is made of the same stuff as you.`,
  'seng-out': (m) => `The ${m}’s month takes a little from you.`,
  'geuk-out': (m) => `You hold the reins in the ${m}’s month.`,
  'geuk-in': (m) => `The ${m}’s month leans on you.`,
  xing: (m) => `The ${m}’s month rubs you the wrong way.`,
  hai: (m) => `The ${m}’s month crosses your wires.`,
  pa: (m) => `The ${m}’s month loosens what you’ve tied up.`,
  chung: (m) => `The ${m}’s month faces yours.`,
}

const REASONS_KO: Record<DailyRelation, (month: string) => string> = {
  yukhap: (m) => `하나뿐인 짝, ${m}의 달이에요.`,
  samhap: (m) => `나와 삼합인 ${m}의 달이에요.`,
  'seng-in': (m) => `${m}의 달이 나를 북돋아요.`,
  same: () => '내 달이에요.',
  bihwa: (m) => `${m}의 달은 나와 기운이 같아요.`,
  'seng-out': (m) => `${m}의 달이 내 힘을 조금 가져가요.`,
  'geuk-out': (m) => `${m}의 달에는 내가 고삐를 쥐어요.`,
  'geuk-in': (m) => `${m}의 달이 나를 조금 눌러요.`,
  xing: (m) => `${m}의 달과는 조금 삐걱거려요.`,
  hai: (m) => `${m}의 달에는 말이 엇갈려요.`,
  pa: (m) => `${m}의 달에는 묶어 둔 것이 느슨해져요.`,
  chung: (m) => `${m}의 달은 내 달의 맞은편이에요.`,
}

export const SHARED: Record<Locale, SharedWords> = {
  en: {
    title: (animal, year) => `${en(animal)} in ${year}: Korean Zodiac, Month by Month`,
    h1: (animal, year, yearAnimal) =>
      animal === yearAnimal
        ? `The ${en(animal)} in ${year}, its own year`
        : `The ${en(animal)} in ${year}, the Year of the ${en(yearAnimal)}`,
    sameAnimals:
      'The Korean zodiac has the same twelve animals as the Chinese zodiac. What can differ is the day the year starts.',
    checked: (day) => `Checked ${day}`,
    best: (months) => `Best months: ${months}`,
    easy: (month) => `Go easy: ${month}`,
    parts: {
      theYear: (animal, year, isOwn) =>
        isOwn ? 'What your own year means' : `How ${year} meets the ${en(animal)}`,
      months: (animal) => `The ${en(animal)}’s twelve months`,
      days: 'Three days to use, one to go easy',
      birthdays: (animal) => `Are you really ${withArticle(animal)}?`,
      samjae: ({ stage, years }) =>
        stage ? 'Samjae, the three quiet years' : `Samjae: ${years[0]} to ${years[2]}`,
      limits: 'What this page can’t know',
      sources: 'Where this comes from',
      more: (animal) => `More for the ${en(animal)}`,
    },
    kinds: {
      'with-you': 'Goes with you',
      'feeds-you': 'Feeds you',
      steady: 'Steady',
      slower: 'Slower',
      'go-easy': 'Go easy',
    },
    reason: (relation, monthAnimal) => REASONS_EN[relation](en(monthAnimal)),
    monthNote: 'Dates are New York time. A month starts in the middle of its first day.',
    dayRule:
      'Every day has an animal too. The three to use are the first weekend days in your best months whose animal goes with yours. The one to go easy has the same animal as the month that faces you.',
    goEasy: 'Go easy',
    dayOf: (animal) => `${en(animal)} day`,
    ranges: (before) =>
      `The first line is the lunar year, the way the US and China count it. The second is the minute the saju year began in New York. Born earlier that January or February? Then you’re ${withArticle(before)}.`,
    yearName: (element, animal) => `${ELEMENTS[element].en} ${en(animal)}`,
    turns: (age) => (age === 0 ? 'born this year' : `turns ${age}`),
    inKorea: (range) => `In Korea ${range}`,
    sajuFrom: (day, time) => `Saju from ${day}, ${time}`,
    inLosAngeles: (day, time) => `${day}, ${time} in Los Angeles`,
    bornOn: (day) => `Born on ${day}?`,
    samjae: ({ stage, years }, year) => {
      const custom =
        'Samjae is a Korean custom: three years in a row, once in every twelve, to take quietly. It isn’t a warning.'
      if (stage === 'leaves')
        return `${custom} Yours began in ${years[0]}, and ${year} is the last of them.`
      if (stage)
        return `${custom} Yours run from ${years[0]} to ${years[2]}, so ${year} is one of them.`
      return years[0] === year + 1
        ? `${custom} Yours start next, in ${years[0]}, and run until ${years[2]}. ${year} is still outside.`
        : `${custom} Yours are a way off, from ${years[0]} to ${years[2]}.`
    },
    limits: (animal) =>
      `About one person in twelve is ${withArticle(animal)}, so this page can only talk about the year. A whole saju chart also uses the month, the day and the hour you were born, and it can say something else.`,
    calendar:
      'The free calendar goes by your whole birthday and shows the days that are good for you, not for one person in twelve.',
    sources: (day) =>
      `All dates and times are worked out from the position of the sun and the moon. We checked them against two other calendar programs on ${day}.`,
    today: (animal) => `Today for the ${en(animal)}`,
    pair: (animal, other) => `${en(animal)} and ${en(other)}`,
    tones: {
      partner: 'fixed partners',
      'stubborn-partner': 'partners by tradition, and stubborn ones',
      trio: 'in one trio',
      across: 'across the circle',
    },
    alsoSheep: 'also called Sheep',
    table: 'Who’s at your table?',
    ended: (year, animal, day) =>
      `The Year of the ${en(animal)} ended on ${day}. This page stays as it was in ${year}.`,
  },
  ko: {
    title: (animal, year) => `${year}년 ${ko(animal)}, 달마다 보는 한 해`,
    h1: (animal, year, yearAnimal) =>
      animal === yearAnimal
        ? `${year}년은 ${ko(animal)}의 해`
        : `${year}년 ${own(yearAnimal)}의 해, ${ko(animal)}는`,
    sameAnimals:
      '한국의 띠는 중국의 띠와 똑같은 열두 동물이에요. 다를 수 있는 것은 해가 시작되는 날이에요.',
    checked: (day) => `${day} 확인`,
    best: (months) => `좋은 달: ${months}`,
    easy: (month) => `천천히: ${month}`,
    parts: {
      theYear: (animal, year, isOwn) => (isOwn ? '내 해가 뜻하는 것' : `${year}년과 ${ko(animal)}`),
      months: (animal) => `${ko(animal)}의 열두 달`,
      days: '쓸 날 셋, 천천히 갈 날 하나',
      birthdays: (animal) => `정말 ${ko(animal)}일까요?`,
      samjae: ({ stage, years }) =>
        stage ? '삼재, 조용히 지내는 세 해' : `삼재: ${years[0]}년부터 ${years[2]}년`,
      limits: '이 글이 알 수 없는 것',
      sources: '어디에서 온 내용인가요',
      more: (animal) => `${ko(animal)}를 위한 다른 글`,
    },
    kinds: {
      'with-you': '잘 맞아요',
      'feeds-you': '북돋아요',
      steady: '보통이에요',
      slower: '느려요',
      'go-easy': '천천히',
    },
    reason: (relation, monthAnimal) => REASONS_KO[relation](own(monthAnimal)),
    monthNote: '날짜는 뉴욕 시간이에요. 한 달은 첫날의 한가운데에서 시작해요.',
    dayRule:
      '날에도 저마다 동물이 있어요. 쓸 날 셋은 좋은 달마다 나와 잘 맞는 동물의 첫 주말이에요. 천천히 갈 날은 나와 마주 서는 달과 같은 동물의 날이에요.',
    goEasy: '천천히',
    dayOf: (animal) => `${own(animal)}의 날`,
    ranges: (before) =>
      `첫 줄은 미국과 중국이 세는 음력 한 해예요. 둘째 줄은 뉴욕에서 사주의 한 해가 시작된 시각이에요. 그해 1월이나 2월에 이보다 먼저 태어났다면 ${ko(before)}예요.`,
    yearName: (element, animal) => `${ELEMENTS[element].ko}의 ${ko(animal)}`,
    turns: (age) => (age === 0 ? '올해 태어나요' : `${age}살이 돼요`),
    inKorea: (range) => `한국은 ${range}`,
    sajuFrom: (day, time) => `사주는 ${day} ${time}부터`,
    inLosAngeles: (day, time) => `로스앤젤레스는 ${day} ${time}`,
    bornOn: (day) => `${day}에 태어났다면`,
    samjae: ({ stage, years }, year) => {
      const custom =
        '삼재는 열두 해에 한 번, 세 해를 내리 조용히 보내는 한국의 풍습이에요. 경고는 아니에요.'
      if (stage === 'leaves')
        return `${custom} ${years[0]}년에 시작됐고, ${year}년이 그 마지막 해예요.`
      if (stage)
        return `${custom} ${years[0]}년부터 ${years[2]}년까지라, ${year}년도 그 안에 들어요.`
      return years[0] === year + 1
        ? `${custom} 바로 다음인 ${years[0]}년에 시작해 ${years[2]}년까지예요. ${year}년은 아직 아니에요.`
        : `${custom} ${years[0]}년부터 ${years[2]}년까지라 아직 멀었어요.`
    },
    limits: (animal) =>
      `열두 사람 가운데 한 사람은 ${ko(animal)}라서, 이 글은 한 해만 이야기할 수 있어요. 사주는 태어난 달과 날과 시까지 함께 보고, 다른 이야기를 할 수도 있어요.`,
    calendar:
      '무료 달력은 생년월일 전체로 보고, 열두 사람 가운데 한 사람이 아니라 나에게 좋은 날을 보여 줘요.',
    sources: (day) =>
      `모든 날짜와 시각은 해와 달의 위치로 계산했어요. ${day}에 다른 달력 프로그램 두 가지와 맞춰 보았어요.`,
    today: (animal) => `${ko(animal)} 오늘의 운세`,
    pair: (animal, other) => `${ko(animal)}와 ${ko(other)}`,
    tones: {
      partner: '하나뿐인 짝',
      'stubborn-partner': '옛날부터 짝이지만 고집 센 사이',
      trio: '같은 삼합',
      across: '맞은편',
    },
    alsoSheep: '',
    table: '우리 상에는 누가 있을까요?',
    ended: (year, animal, day) =>
      `${own(animal)}의 해는 ${day}에 끝났어요. 이 글은 ${year}년 그대로 남겨 두었어요.`,
  },
}

/** Claims that our own calendar can't show. */
export const SOURCES = {
  lunarNewYear: {
    href: 'https://www.hko.gov.hk/en/gts/time/calendar/pdf/files/2027e.pdf',
    label: {
      en: 'Lunar New Year 2027: Hong Kong Observatory',
      ko: '2027년 음력설: 홍콩 천문대(영어)',
    },
  },
  samjae: {
    href: 'https://www.koreatimes.co.kr/lifestyle/others/20130131/222-samjae-three-ill-fated-years',
    label: { en: 'Samjae: The Korea Times', ko: '삼재: 코리아타임스(영어)' },
  },
} satisfies Record<string, SourceLink>
