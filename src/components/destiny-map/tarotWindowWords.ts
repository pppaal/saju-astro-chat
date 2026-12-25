import type { SiteLocale } from '@/components/site/links'

interface TarotWindowWords {
  hint: string
  next: string
  close: string
  asked: string
  change: string
  draw: (cards: number) => string
  drawing: string
  toChat: string
  onPage: string
  again: string
}

/** What only the cards inside a chat say. The rest is in START_WORDS and READING_WORDS, as on /tarot. */
export const TAROT_WINDOW_WORDS: Record<SiteLocale, TarotWindowWords> = {
  en: {
    hint: 'A clear question gets a clearer answer.',
    next: 'Choose how many cards',
    close: 'Close',
    asked: 'Your question',
    change: 'Change the question',
    draw: (n) => (n === 1 ? 'Draw my card' : 'Draw my cards'),
    drawing: 'Drawing your cards…',
    toChat: 'Go on with the chat',
    onPage: 'Go deeper on the tarot page',
    again: 'Draw again',
  },
  ko: {
    hint: '구체적으로 물을수록 답도 또렷해져요.',
    next: '카드 장수 고르기',
    close: '닫기',
    asked: '질문',
    change: '질문 바꾸기',
    draw: () => '카드 뽑기',
    drawing: '카드를 뽑고 있어요…',
    toChat: '상담 계속하기',
    onPage: '타로 페이지에서 더 깊이 보기',
    again: '다시 뽑기',
  },
}
