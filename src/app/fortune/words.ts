import type { SiteLocale } from '@/components/site/links'
import { articleFor } from '@/lib/fortune/findAnimal'

interface FortuneWords {
  /** What the list of all twelve is called, on the way back and for search engines. */
  all: string
  todayIs: (day: string) => string
  /** The words before and after the name of a city. */
  datesFollow: readonly [string, string]
  index: {
    title: string
    /** Under the title: what this is and how it is worked out. */
    about: string
    /** `ipchun`: when the animal year turns. */
    find: { title: string; lead: string; ipchun: string }
    list: string
    next: string
  }
  animal: {
    title: (animal: string) => string
    /** Other names for the same animal, by the name in its address. */
    alsoCalled: Record<string, string | undefined>
    notSure: string
    today: string
    advice: string
    why: string
    inStep: (animals: string) => string
    week: (animal: string) => string
    nextStrong: (day: string, grade: string) => string
    noStrong: string
    sevenDays: string
    next: (animal: string) => string
    free: string
    others: string
  }
}

export const FORTUNE_WORDS: Record<SiteLocale, FortuneWords> = {
  en: {
    all: 'Daily Zodiac Fortune',
    todayIs: (day) => `Today is a ${day} day`,
    datesFollow: ['Dates follow ', ' time'],
    index: {
      title: 'Korean Zodiac Daily Fortune',
      about:
        'In Korean astrology every day has its own animal and element. We compare today’s with each of the 12 animals using the classic rules of harmony and clash — the same date always gives the same answer, not AI guesswork.',
      find: {
        title: 'Find your animal',
        lead: 'Pick the year you were born.',
        ipchun:
          'Your animal year starts at Ipchun, the “start of spring” around February 4, not on January 1. Born in January or early February? You count as the year before.',
      },
      list: 'Today for all 12 animals',
      next: 'Your zodiac sign is one of eight characters in a full saju chart. The Fortune Calendar reads each day from your complete birth chart.',
    },
    animal: {
      title: (animal) => `${animal} Daily Fortune`,
      alsoCalled: { sheep: 'Also called the Goat or the Ram.' },
      notSure: 'Not sure this is your animal?',
      today: 'Today',
      advice: 'Today’s advice',
      why: 'Why today looks like this',
      inStep: (animals) =>
        `In step with today: ${animals}. People born under these signs are having an easy day — good partners for asks and plans.`,
      week: (animal) => `Your week as ${articleFor(animal)} ${animal}`,
      nextStrong: (day, grade) =>
        `Your next strong day: ${day} (${grade}). If something big can wait, that’s a good day for it.`,
      noStrong: 'No standout day this week — steady effort wins.',
      sevenDays: 'The next 7 days',
      next: () =>
        'This reading uses only today’s animal and your sign, with the classic rules of harmony and clash. Your birth-year animal is one of eight parts of a full Korean birth chart, so your whole chart may read today differently.',
      free: 'All free tools',
      others: 'Other signs',
    },
  },
  ko: {
    all: '띠별 오늘의 운세',
    todayIs: (day) => `오늘은 ${day}의 날`,
    datesFollow: ['날짜는 ', ' 시간 기준이에요'],
    index: {
      title: '띠별 오늘의 운세',
      about:
        '한국 사주에서는 날마다 동물과 오행이 하나씩 붙어요. 오늘의 동물을 12띠 각각과 견주어 잘 맞는지, 부딪히는지를 옛 규칙대로 계산합니다 — AI가 지어내는 글이 아니라, 같은 날짜엔 언제나 같은 답이 나와요.',
      find: {
        title: '내 띠 찾기',
        lead: '태어난 해를 고르세요.',
        ipchun:
          '띠는 1월 1일이 아니라 입춘(봄의 시작, 2월 4일 무렵)에 바뀌어요. 1월이나 2월 초에 태어났다면 앞 해의 띠예요.',
      },
      list: '12띠 오늘의 운세',
      next: '띠는 사주 여덟 글자 중 한 글자(년지)만 본 대략적 흐름입니다. 운흐름 캘린더는 생년월일시 전체로 하루하루를 봐요.',
    },
    animal: {
      title: (animal) => `${animal} 오늘의 운세`,
      alsoCalled: {},
      notSure: '내 띠가 맞는지 확인하기',
      today: '오늘의 흐름',
      advice: '오늘의 조언',
      why: '왜 이런 날일까요',
      inStep: (animals) =>
        `오늘 기운과 가장 잘 맞는 띠: ${animals} — 부탁이나 함께할 일을 꺼내기 좋은 상대예요.`,
      week: (animal) => `${animal}의 이번 주`,
      nextStrong: (day, grade) =>
        `다음으로 좋은 날: ${day} (${grade}). 중요한 부탁이나 시작은 그날로 미뤄도 좋아요.`,
      noStrong: '이번 주엔 특별히 튀는 좋은 날이 없어요 — 꾸준함이 이기는 한 주입니다.',
      sevenDays: '이번 주 7일',
      next: (animal) =>
        `이 운세는 오늘의 동물과 ${animal}의 옛 궁합 규칙으로만 계산한 것입니다. 띠는 사주 여덟 글자 중 한 글자 — 생년월일시 전체로 보면 오늘의 답이 달라질 수 있어요.`,
      free: '무료 도구 전체',
      others: '다른 띠 보기',
    },
  },
}
