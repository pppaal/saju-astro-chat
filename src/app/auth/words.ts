import type { ErrorWords } from '@/components/site/errorWords'
import type { SiteLocale } from '@/components/site/links'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'

export const AUTH_WORDS = {
  en: {
    title: 'Sign in',
    lead: `It’s free. New accounts start with ${SIGNUP_BONUS_CREDITS} credits, good for ${SIGNUP_BONUS_VALID_DAYS} days.`,
    back: 'Then you’ll go right back to where you were.',
    again: 'Try signing in again',
    home: 'Home page',
  },
  ko: {
    title: '로그인',
    lead: `무료예요. 새로 가입하면 ${SIGNUP_BONUS_CREDITS} 크레딧을 드리고, ${SIGNUP_BONUS_VALID_DAYS}일 동안 쓸 수 있어요.`,
    back: '로그인하면 보던 곳으로 바로 돌아가요.',
    again: '다시 로그인',
    home: '홈으로',
  },
} satisfies Record<SiteLocale, Record<string, string>>

/**
 * What stopped the sign-in. Nobody is signed in and nothing is charged in any of these cases:
 * signing in never touches credits.
 */
const PROBLEMS = {
  /** Mostly our database not answering for a moment, sometimes a browser that blocks cookies. */
  unknown: {
    en: {
      title: 'We couldn’t sign you in',
      text: 'Something went wrong on the way, and nothing was charged. Wait a minute, then try again. If it keeps happening, check that your browser allows cookies.',
    },
    ko: {
      title: '로그인하지 못했어요',
      text: '중간에 문제가 생겼어요. 결제된 것은 없어요. 1분쯤 뒤에 다시 시도해 주세요. 계속 이러면 브라우저에서 쿠키를 허용했는지 확인해 주세요.',
    },
  },
  stopped: {
    en: {
      title: 'Sign-in didn’t finish',
      text: 'The last step between Google and us didn’t go through, so you’re not signed in yet. You can try again.',
    },
    ko: {
      title: '로그인이 끝나지 않았어요',
      text: 'Google과 저희 사이의 마지막 단계가 끝나지 않아서 아직 로그인되지 않았어요. 다시 시도할 수 있어요.',
    },
  },
  otherWay: {
    en: {
      title: 'This email signs in another way',
      text: 'There’s already an account with this email, made with a different way of signing in. Use the one you picked the first time.',
    },
    ko: {
      title: '다른 방법으로 가입한 이메일이에요',
      text: '이 이메일로 만든 계정이 이미 있어요. 처음 가입할 때 쓴 방법으로 로그인해 주세요.',
    },
  },
  expired: {
    en: {
      title: 'That sign-in link no longer works',
      text: 'It was already used, or it’s too old. Start again and you’ll get a new one.',
    },
    ko: {
      title: '더 이상 쓸 수 없는 로그인 링크예요',
      text: '이미 썼거나 너무 오래된 링크예요. 처음부터 다시 로그인해 주세요.',
    },
  },
  denied: {
    en: {
      title: 'This account can’t sign in',
      text: 'Try again with a different Google account.',
    },
    ko: {
      title: '이 계정으로는 로그인할 수 없어요',
      text: '다른 Google 계정으로 다시 시도해 주세요.',
    },
  },
  code: {
    en: {
      title: 'That code didn’t work',
      text: 'Ask for a new code and use the one from the newest email.',
    },
    ko: {
      title: '코드가 맞지 않아요',
      text: '새 코드를 받아 가장 최근 이메일에 있는 코드를 넣어 주세요.',
    },
  },
} satisfies Record<string, Record<SiteLocale, ErrorWords>>

/** The names Auth.js puts behind ?error=. All others, "Configuration" too, mean "we don't know". */
const BY_NAME = new Map<string, keyof typeof PROBLEMS>([
  ['OAuthCallbackError', 'stopped'],
  ['OAuthAccountNotLinked', 'otherWay'],
  ['AccountNotLinked', 'otherWay'],
  ['Verification', 'expired'],
  ['AccessDenied', 'denied'],
  ['CredentialsSignin', 'code'],
])

/** One value of the address, whatever somebody typed there. */
export function oneValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? ''
}

export function signInProblem(error: string, locale: SiteLocale): ErrorWords {
  return PROBLEMS[BY_NAME.get(error) ?? 'unknown'][locale]
}

/** Only a plain error name is shown again, never other text that a link brings along. */
export function signInErrorCode(error: string): string | undefined {
  return /^[A-Za-z]{1,40}$/.test(error) ? error : undefined
}
