import type { SiteLocale } from './links'

export interface ErrorWords {
  title: string
  /** What happened, whether anything was charged or lost, what to do now. */
  text: string
}

/**
 * What a screen says when the page knows nothing better: it crashed, there is no connection, or there
 * is no such page. True on every page: credits are only used by asking for a reading or an answer,
 * never by opening a page, and purchases live on our server.
 */
export const ERROR_WORDS: Record<
  SiteLocale,
  ErrorWords & {
    offline: ErrorWords
    notFound: ErrorWords
    again: string
    trying: string
    home: string
    code: string
  }
> = {
  en: {
    title: 'This page stopped working',
    text: 'This one’s on us. Opening a page never uses credits, and what you’ve bought stays in your account. Try again, or come back in a few minutes.',
    offline: {
      title: 'You’re offline',
      text: 'Check your Wi-Fi or mobile data, then try again. Your account and credits are safe with us.',
    },
    notFound: {
      title: 'We can’t find that page',
      text: 'The link may be old, or the address may have a typo.',
    },
    again: 'Try again',
    trying: 'Trying again',
    home: 'Home page',
    code: 'Error code',
  },
  ko: {
    title: '페이지가 멈췄어요',
    text: '저희 쪽 문제예요. 페이지를 여는 데는 크레딧이 들지 않고, 구매한 것은 계정에 그대로 있어요. 다시 시도하거나 몇 분 뒤에 와 주세요.',
    offline: {
      title: '인터넷이 끊겼어요',
      text: '와이파이나 모바일 데이터를 확인한 뒤 다시 시도해 주세요. 계정과 크레딧은 안전하게 보관돼 있어요.',
    },
    notFound: {
      title: '페이지를 찾을 수 없어요',
      text: '오래된 링크이거나 주소가 잘못 입력됐을 수 있어요.',
    },
    again: '다시 시도',
    trying: '다시 시도하는 중이에요',
    home: '홈으로',
    code: '오류 코드',
  },
}
