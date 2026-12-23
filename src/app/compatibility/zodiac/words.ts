import type { SiteLocale } from '@/components/site/links'

interface ZodiacWords {
  /** What the list of all pairs is called, on the way back and for search engines. */
  all: string
  /** Why the birth year is only the start, before the button that compares two whole charts. */
  next: string
  free: string
  index: {
    title: string
    /** For search engines only. */
    about: string
    lead: string
    /** The words before, on and after the link to the page that finds your sign. */
    notSure: readonly [string, string, string]
    pick: string
    order: string
    fold: (animal: string) => string
  }
  pair: {
    title: (a: string, b: string) => string
    /** The two names in a row of links. */
    names: (a: string, b: string) => string
    strengths: string
    watch: string
    others: (animal: string) => string
  }
}

export const ZODIAC_WORDS: Record<SiteLocale, ZodiacWords> = {
  en: {
    all: 'Zodiac Compatibility',
    next: 'Zodiac-sign compatibility is the big picture from one character, the birth year. Put in two birth dates to compare both full birth charts: eight saju characters each, and astrology.',
    free: 'All free tools',
    index: {
      title: 'Chinese Zodiac Compatibility',
      about:
        'Free compatibility for every pair of the 12 zodiac signs, from classical branch relations.',
      lead: 'Pick two signs to see a match score and reading computed from classical branch relations (harmony, clash).',
      notSure: ['Not sure of your sign? ', 'Find it by birth date', '.'],
      pick: 'Start with your sign',
      order: 'The best matches come first.',
      fold: (animal) => `${animal} matches`,
    },
    pair: {
      title: (a, b) => `${a} & ${b} Compatibility`,
      names: (a, b) => `${a} & ${b}`,
      strengths: 'Strengths',
      watch: 'Watch for',
      others: (animal) => `Other ${animal} matches`,
    },
  },
  ko: {
    all: '띠 궁합',
    next: '띠 궁합은 태어난 해 한 글자로 본 큰 그림이에요. 두 사람의 생년월일을 넣으면 사주 여덟 글자와 별자리까지, 두 차트 전체를 맞춰 볼 수 있어요.',
    free: '무료 도구 전체',
    index: {
      title: '띠 궁합 — 십이지 12띠 궁합',
      about: '12띠 모든 조합의 궁합을 고전 지지 관계로 계산해 무료로 보여줍니다.',
      lead: '두 띠를 고르면 삼합·육합·충 같은 고전 지지 관계로 계산한 궁합 점수와 풀이가 나옵니다.',
      notSure: ['내 띠를 모르겠다면 ', '생년월일로 찾아보세요', '.'],
      pick: '내 띠부터 열어 보세요',
      order: '잘 맞는 띠부터 나와요.',
      fold: (animal) => `${animal} 궁합`,
    },
    pair: {
      title: (a, b) => `${a} ${b} 궁합`,
      names: (a, b) => `${a}·${b}`,
      strengths: '잘 맞는 점',
      watch: '조심할 점',
      others: (animal) => `${animal}의 다른 궁합`,
    },
  },
}
