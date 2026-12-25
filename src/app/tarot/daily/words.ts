import type { SiteLocale } from '@/components/site/links'

interface DailyWords {
  title: string
  lead: string
  drawing: string
  /** Under the title of the page when no card came. */
  failed: { title: string; text: string; offline: string; again: string }
  reversed: (card: string) => string
  streak: (days: number) => string
  tomorrow: string
  share: { title: string; text: string }
  /** The words that go onto the picture to share. */
  picture: { spread: string; eyebrow: string }
  /** What a full reading gives more than this one card. */
  next: string
}

export const DAILY_WORDS: Record<SiteLocale, DailyWords> = {
  en: {
    title: 'One card, one message for today',
    lead: 'Your tarot card of the day. It’s free, and you don’t need to sign in.',
    drawing: 'Drawing your card of the day',
    failed: {
      title: 'We couldn’t draw a card',
      text: 'That was a problem on our side. Please try again.',
      offline: 'We couldn’t reach the site. Check your connection and try again.',
      again: 'Try again',
    },
    reversed: (card) => `${card}, reversed`,
    streak: (days) => `${days} days in a row`,
    tomorrow: 'A new card is waiting for you tomorrow.',
    share: {
      title: 'What did your friends draw?',
      text: 'Send them your card. They get one of their own, free and without signing up.',
    },
    picture: { spread: 'Card of the day', eyebrow: 'TODAY’S TAROT' },
    next: 'This is one short message for today. Ask what you really want to know, and an AI reads the cards you pick for just that.',
  },
  ko: {
    title: '하루 한 장, 오늘의 메시지',
    lead: '오늘의 타로 카드예요. 무료이고, 로그인하지 않아도 돼요.',
    drawing: '오늘의 카드를 뽑고 있어요',
    failed: {
      title: '카드를 뽑지 못했어요',
      text: '저희 쪽 문제였어요. 다시 시도해 주세요.',
      offline: '사이트에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
      again: '다시 시도',
    },
    reversed: (card) => `${card}, 역방향`,
    streak: (days) => `${days}일 연속으로 뽑았어요`,
    tomorrow: '내일은 새로운 카드가 기다려요.',
    share: {
      title: '친구는 무슨 카드를 뽑았을까요?',
      text: '내 카드를 보내 보세요. 친구도 로그인 없이 무료로 한 장을 받아요.',
    },
    picture: { spread: '오늘의 카드', eyebrow: '오늘의 타로' },
    next: '이건 오늘을 위한 짧은 메시지예요. 정말 궁금한 걸 직접 물어보면, 고른 카드로 AI가 그 이야기만 더 길게 풀어 드려요.',
  },
}
