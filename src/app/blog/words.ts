import type { SiteLocale } from '@/components/site/links'

interface BlogWords {
  title: string
  lead: string
  /** Under the title: words, a link, words, a link, words. */
  jump: { before: string; cards: string; between: string; pillars: string; after: string }
  blog: string
  cards: { title: string; lead: string }
  pillars: { title: string; lead: string }
  groups: Record<string, string>
  minutes: (count: number) => string
  related: string
  /** The quieter link under the next step, by the page it leads to. */
  also: Record<string, string>
}

export const BLOG_WORDS: Record<SiteLocale, BlogWords> = {
  en: {
    title: 'Insights & Guides',
    lead: 'Explore evergreen guides for practical insights across astrology, Saju, and Tarot',
    jump: {
      before: 'Looking for one card or one day? Go to the ',
      cards: '78 tarot cards',
      between: ' or the ',
      pillars: '60 day pillars',
      after: '.',
    },
    blog: 'Blog',
    cards: {
      title: 'What each tarot card means',
      lead: 'All 78 cards, upright and reversed.',
    },
    pillars: {
      title: 'What each day pillar means',
      lead: 'Your day pillar is the pair of signs for the day you were born. In saju, it is read as the heart of your chart.',
    },
    groups: {
      major: 'Major Arcana',
      wands: 'Wands',
      cups: 'Cups',
      swords: 'Swords',
      pentacles: 'Pentacles',
      wood: 'Wood days',
      fire: 'Fire days',
      earth: 'Earth days',
      metal: 'Metal days',
      water: 'Water days',
    },
    minutes: (count) => `${count} min read`,
    related: 'Related articles',
    also: {
      '/destiny-counselor': 'Or ask a question about your chart',
      '/compatibility': 'Or ask a question about the two of you',
    },
  },
  ko: {
    title: '인사이트 & 가이드',
    lead: '업데이트되는 상시 가이드로 점성술·사주·타로 인사이트를 빠르게 확인하세요',
    jump: {
      before: '카드 한 장이나 일주 하나를 찾고 있다면 ',
      cards: '타로 78장',
      between: ' 또는 ',
      pillars: '60일주',
      after: '로 바로 가세요.',
    },
    blog: '블로그',
    cards: {
      title: '타로 카드마다의 의미',
      lead: '78장 모두, 정방향과 역방향.',
    },
    pillars: {
      title: '일주마다의 의미',
      lead: '일주는 태어난 날의 천간과 지지예요. 사주에서는 나 자신을 가장 직접적으로 보여 주는 기둥으로 읽어요.',
    },
    groups: {
      major: '메이저 아르카나',
      wands: '완드',
      cups: '컵',
      swords: '소드',
      pentacles: '펜타클',
      wood: '목(木) 일주',
      fire: '화(火) 일주',
      earth: '토(土) 일주',
      metal: '금(金) 일주',
      water: '수(水) 일주',
    },
    minutes: (count) => `${count}분 읽기`,
    related: '관련 글',
    also: {
      '/destiny-counselor': '또는 내 차트에 대해 질문하기',
      '/compatibility': '또는 우리 둘에 대해 질문하기',
    },
  },
}
