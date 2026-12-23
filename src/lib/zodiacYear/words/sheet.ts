/**
 * The sheet to print. The words stay the same every year, the days and times come from the engine. They are only true in
 * a year that starts on two different days (2027, 2028, then not again before 2050).
 */
import { ANIMAL_KO, ANIMAL_NAMES } from '../animals'
import { listText, timeText, weekdayName, type Locale } from '../format'
import { HUB_PATH } from '../paths'
import type { ZodiacYearHubFacts } from '../types'

/** On paper nobody can tap a link, so the address stands there in full. */
export const PRINTED_ADDRESS = `destinypal.com${HUB_PATH}`

export interface SheetWords {
  title: (facts: ZodiacYearHubFacts) => string
  description: (facts: ZodiacYearHubFacts) => string
  h1: string
  lead: (facts: ZodiacYearHubFacts) => string
  print: string
  /** Under the button, not on paper. */
  printNote: string
  why: {
    title: string
    text: (facts: ZodiacYearHubFacts) => string
    rare: (years: string) => string
  }
  family: { title: string; text: string }
  customs: { title: string; items: readonly { name: string; text: string }[] }
  /** One of the sources: our own work. */
  moon: string
  free: string
  /** From the hub to the sheet. */
  link: string
}

/** The other years since 1936 with two first days: "1944, 1954 and 2028". */
export function otherSplitYears({ year, splitYears }: ZodiacYearHubFacts, locale: Locale): string {
  const others = splitYears.filter((split) => split.year !== year.year)
  return listText(
    others.map((split) => `${split.year}`),
    locale
  )
}

export const SHEET: Record<Locale, SheetWords> = {
  en: {
    title: ({ year: { year, animal } }) =>
      `Lunar New Year ${year} Printable: Year of the ${ANIMAL_NAMES[animal].en}`,
    description: ({ year: { year } }) =>
      `One free page to print for a class or a library: why Korea’s new year comes a day later in ${year}, the twelve animals, and lines for your own family.`,
    h1: 'Two new years, one moon',
    lead: ({ year: { year, animal } }) =>
      `Lunar New Year ${year} starts the Year of the ${ANIMAL_NAMES[animal].en}. The US and China keep it one day before Korea does.`,
    print: 'Print this sheet',
    printNote: 'One page, and free to copy for a class, a library or a family table.',
    why: {
      title: 'Why are there two days?',
      text: ({ year: { year }, newMoon: { beijing, seoul } }) =>
        `The lunar year begins on the day of the new moon. In ${year} the moon is new on ${weekdayName(beijing.day, 'en')} at ${timeText(beijing, 'en')} in Beijing. Clocks in Seoul are one hour ahead, so there it’s ${timeText(seoul, 'en')} and already ${weekdayName(seoul.day, 'en')}. One moon, two dates.`,
      rare: (years) => `It’s rare. The other years since 1936 are ${years}.`,
    },
    family: {
      title: 'Which animal are you?',
      text: `Find the year you were born, then write your family on the lines. The animal changes at Lunar New Year and not on January 1. If you were born in January or February, check your day at ${PRINTED_ADDRESS}.`,
    },
    customs: {
      title: 'How people in Korea keep the day',
      items: [
        {
          name: 'Sebae',
          text: 'A deep bow to parents and grandparents, who give a kind word and a little money back.',
        },
        {
          name: 'Tteokguk',
          text: 'A clear soup with sliced rice cake. The whole family eats it.',
        },
        {
          name: 'Saehae bok mani badeuseyo',
          text: 'What people say to each other. It means “Have a happy New Year.”',
        },
      ],
    },
    moon: 'Time of the new moon: worked out from the moon’s position and checked with two other calendar programs',
    free: 'Free to print and copy',
    link: 'A sheet to print for a class or a library',
  },
  ko: {
    title: ({ year: { year, animal } }) =>
      `${year}년 음력설 인쇄용 한 장: ${ANIMAL_KO[animal]}의 해`,
    description: ({ year: { year } }) =>
      `학교와 도서관에서 쓸 수 있는 무료 인쇄용 한 장이에요. ${year}년에 한국의 설이 하루 늦은 이유와 열두 띠, 가족의 이름을 적을 줄이 있어요.`,
    h1: '설은 둘, 달은 하나',
    lead: ({ year: { year, animal } }) =>
      `${year}년 음력설에 ${ANIMAL_KO[animal]}의 해가 시작해요. 미국과 중국은 한국보다 하루 먼저 설을 쇠요.`,
    print: '이 종이 인쇄하기',
    printNote: '한 장이에요. 학교, 도서관, 집에서 마음껏 복사해 쓰세요.',
    why: {
      title: '왜 날이 둘일까요?',
      text: ({ year: { year }, newMoon: { beijing, seoul } }) =>
        `음력 한 해는 새 달이 뜨는 날에 시작해요. ${year}년에는 베이징에서 ${weekdayName(beijing.day, 'ko')} ${timeText(beijing, 'ko')}이에요. 서울 시계는 한 시간 빨라서 벌써 ${weekdayName(seoul.day, 'ko')} ${timeText(seoul, 'ko')}이에요. 달은 하나인데 날짜가 둘이에요.`,
      rare: (years) => `드문 일이에요. 1936년부터 이런 해는 ${years}년이 더 있어요.`,
    },
    family: {
      title: '나는 무슨 띠일까요?',
      text: `태어난 해를 찾고, 줄 위에 가족의 이름을 적어 보세요. 띠는 1월 1일이 아니라 음력설에 바뀌어요. 1월이나 2월에 태어났다면 ${PRINTED_ADDRESS}에서 확인해 보세요.`,
    },
    customs: {
      title: '한국은 설을 이렇게 보내요',
      items: [
        {
          name: '세배',
          text: '부모님과 조부모님께 깊이 절을 하고, 덕담과 세뱃돈을 받아요.',
        },
        { name: '떡국', text: '얇게 썬 떡을 넣은 맑은 국이에요. 온 가족이 먹어요.' },
        { name: '새해 복 많이 받으세요', text: '서로 나누는 새해 인사예요.' },
      ],
    },
    moon: '새 달이 뜨는 때: 달의 위치로 계산하고 다른 달력 프로그램 두 가지와 맞춰 보았어요',
    free: '마음껏 인쇄하고 복사하세요',
    link: '학교와 도서관에서 쓰는 인쇄용 한 장',
  },
}
