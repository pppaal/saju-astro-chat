import type { SiteLocale } from '@/components/site/links'
import type { Suit } from '@/lib/tarot/tarot.types'

interface CardName {
  name: string
  nameKo: string
}

interface CardWords {
  /** On the way back from a card, and at its end. */
  list: string
  all: string
  /** The one next step, under a card and under the list. */
  daily: { text: string; button: string; reading: string }
  index: {
    title: string
    lead: string
    daily: string
    /** What a screen reader calls the row of the five suits. */
    jump: string
    suits: Record<Suit, { short: string; about: (cards: number) => string }>
    today: string
  }
  card: {
    title: (card: CardName) => string
    /** What a screen reader says for the picture, and for the one lying upside down. */
    picture: (card: CardName) => string
    turned: (card: CardName) => string
    upright: string
    reversed: string
    advice: string
    motion: { play: string; wait: string; stop: string }
    today: (card: CardName) => string
    more: string
    before: string
    after: string
  }
}

export const CARD_WORDS: Record<SiteLocale, CardWords> = {
  en: {
    list: 'Card Meanings',
    all: 'All 78 cards',
    daily: {
      text: 'Draw a free card of the day — no sign-up. For deeper questions, try an AI tarot reading.',
      button: 'Draw today’s card',
      reading: 'AI tarot reading',
    },
    index: {
      title: 'Tarot Card Meanings — All 78 Cards',
      lead: 'Upright and reversed meanings, keywords, and advice for all 78 tarot cards. Tap a card for its full interpretation.',
      daily: 'Draw your free card of the day',
      jump: 'Jump to a suit',
      suits: {
        major: { short: 'Major', about: (n) => `${n} cards about life’s big turning points.` },
        wands: { short: 'Wands', about: (n) => `${n} cards about drive, plans, and passion.` },
        cups: { short: 'Cups', about: (n) => `${n} cards about feelings, love, and friendship.` },
        swords: {
          short: 'Swords',
          about: (n) => `${n} cards about thoughts, choices, and conflict.`,
        },
        pentacles: { short: 'Pentacles', about: (n) => `${n} cards about money, work, and home.` },
      },
      today: 'Which card is yours today?',
    },
    card: {
      title: ({ name }) => `${name} Tarot Card Meaning`,
      picture: ({ name }) => `${name} tarot card`,
      turned: ({ name }) => `${name} tarot card, upside down`,
      upright: 'Upright Meaning',
      reversed: 'Reversed Meaning',
      advice: 'Advice',
      motion: { play: 'See it move', wait: 'One moment', stop: 'Hold it still' },
      // Somebody who came to read about Death should not be asked whether Death will show up.
      today: ({ name }) =>
        `Will ${name === 'Death' ? 'the Death card' : name} show up for you today?`,
      more: 'More cards',
      before: 'The card before',
      after: 'The next card',
    },
  },
  ko: {
    list: '카드 의미 사전',
    all: '78장 전체 보기',
    daily: {
      text: '로그인 없이 오늘의 타로 한 장을 무료로 뽑아보세요. 더 깊은 질문은 AI 타로 리딩으로.',
      button: '오늘의 타로 뽑기',
      reading: 'AI 타로 리딩',
    },
    index: {
      title: '타로 카드 의미 사전 — 78장 전체',
      lead: '타로 카드 78장의 정방향·역방향 의미, 키워드, 조언을 카드별로 정리했습니다. 카드를 눌러 자세한 해석을 확인하세요.',
      daily: '오늘의 타로 한 장 무료로 뽑기',
      jump: '슈트로 바로 가기',
      suits: {
        major: { short: '메이저', about: (n) => `인생의 큰 전환점을 다루는 ${n}장이에요.` },
        wands: { short: '완드', about: (n) => `의욕, 계획, 열정을 다루는 ${n}장이에요.` },
        cups: { short: '컵', about: (n) => `감정, 사랑, 우정을 다루는 ${n}장이에요.` },
        swords: { short: '소드', about: (n) => `생각, 선택, 갈등을 다루는 ${n}장이에요.` },
        pentacles: { short: '펜타클', about: (n) => `돈, 일, 집을 다루는 ${n}장이에요.` },
      },
      today: '오늘 나의 카드는 무엇일까요?',
    },
    card: {
      title: ({ name, nameKo }) => `${nameKo}(${name}) 카드 의미`,
      picture: ({ name, nameKo }) => `${nameKo}(${name}) 타로 카드`,
      turned: ({ name, nameKo }) => `거꾸로 놓인 ${nameKo}(${name}) 타로 카드`,
      upright: '정방향 의미',
      reversed: '역방향 의미',
      advice: '조언',
      motion: { play: '움직이는 모습 보기', wait: '잠시만요', stop: '멈추기' },
      today: ({ nameKo }) => `오늘 ${nameKo} 카드가 나올까요?`,
      more: '다른 카드',
      before: '앞 카드',
      after: '다음 카드',
    },
  },
}
