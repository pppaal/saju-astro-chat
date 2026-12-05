/**
 * 로그인 경로 문구 — 로그인 시트(LoginRequiredModal) · Google 패널(v9) · /auth/signin · /auth/error ·
 * 로그인 뒤 약관 동의 시트(LegalConsentModal)가 함께 쓴다(S2, 브리프 §3.3 · 시안 SignIn9).
 *
 * - 모든 문구는 ko/en 한 쌍(Bi). 영어 쪽에 한글을 넣지 않는다. 'FREE!' · 호박색 강조 없음.
 * - 가입 보너스 수는 문구에 적지 않는다 — '{n}' 자리표시자에 SIGNUP_BONUS_CREDITS(creditService 의
 *   SIGNUP_BONUS 에 tsc 로 묶인 클라이언트용 값)를 넣는다. 서버 상수가 바뀌면 문구도 따라간다.
 * - 화면에 무엇을 위해 로그인하는지(맥락 제목)는 SignInContext 로 고른다. 호출부가 맥락을 안 주면
 *   경로의 퍼널 표면(funnelSurfaceForPath)에서 정한다(signInContextForSurface).
 *
 * ko 문구는 구현자 초안이다(결정 6) — PR 본문에 원어민 검토용으로 적는다.
 */

import { pick, type Bi, type Lang } from '@/lib/i18n/bi'
import type { FunnelSurface } from '@/lib/metrics/funnelEvents'
import { SIGNUP_BONUS_CREDITS } from '@/components/v9/moneyCopy'

export type { Bi, Lang }
export { pick, SIGNUP_BONUS_CREDITS }

/** 로그인을 묻는 자리 — 시트 제목이 달라진다. */
export type SignInContext = 'send' | 'compat' | 'tarot' | 'buy' | 'default'

export const SIGNIN_CONTEXTS: readonly SignInContext[] = [
  'send',
  'compat',
  'tarot',
  'buy',
  'default',
] as const

/**
 * 호출부가 맥락을 주지 않았을 때 — 경로의 퍼널 표면으로 정한다. 상담사에선 질문을 보낼 때, 궁합에선
 * 상담 메시지를 보낼 때, 타로에선 리딩을 열 때, 요금제에선 팩을 살 때 로그인을 묻는다.
 */
export function signInContextForSurface(surface: FunnelSurface): SignInContext {
  switch (surface) {
    case 'counselor':
      return 'send'
    case 'compat':
    case 'compat_free':
      return 'compat'
    case 'tarot':
      return 'tarot'
    case 'pricing':
    case 'paywall':
      return 'buy'
    default:
      return 'default'
  }
}

/** 로그인 시트(SignIn9). */
export const SIGNIN = {
  /** 머리 줄 mono 눈썹 — 대화상자 이름의 앞부분(e2e · 포커스 테스트가 'Sign in required' 를 찾는다). */
  eyebrow: { ko: '로그인 필요', en: 'Sign in required' },
  title: {
    send: { ko: '로그인하고 질문을 보내세요.', en: 'Sign in to send your question.' },
    /** '{name}' = 궁합 상대의 이름. */
    compat: {
      ko: '로그인하고 {name}님과의 궁합을 물어보세요.',
      en: 'Sign in to ask about you and {name}.',
    },
    /** 상대 이름을 모를 때. */
    compatPair: {
      ko: '로그인하고 두 사람의 궁합을 물어보세요.',
      en: 'Sign in to ask about the two of you.',
    },
    tarot: { ko: '로그인하고 카드를 읽어 보세요.', en: 'Sign in to read your cards.' },
    buy: { ko: '로그인하고 크레딧을 구매하세요.', en: 'Sign in to buy credits.' },
    default: { ko: '로그인하고 이어서 하세요.', en: 'Sign in to keep going.' },
  },
  /** 값 한 줄 — '{credits}' 자리에 굵은 credits 문구, '{n}' = 가입 보너스 수. */
  value: {
    ko: '새 계정에는 {credits}가 들어 있어요 — 질문 약 {n}번이에요. 카드 등록도, 해지할 것도 없어요.',
    en: 'New accounts get {credits} — about {n} questions. No card needed, nothing to cancel.',
  },
  credits: { ko: '무료 크레딧 {n}개', en: '{n} free credits' },
  /** 판독 띠 — FREE · CARD · KEEPS(값은 CSS 로 대문자). */
  readoutFree: { ko: '무료', en: 'Free' },
  readoutCreditsUnit: { ko: '크레딧', en: 'credits' },
  readoutCard: { ko: '카드', en: 'Card' },
  readoutCardValue: { ko: '필요 없음', en: 'not needed' },
  readoutKeeps: { ko: '저장', en: 'Keeps' },
  readoutKeepsValue: { ko: '차트 + 대화', en: 'chart + chats' },
  readoutAria: { ko: '새 계정 혜택', en: 'What a new account gets' },
  notNow: { ko: '나중에', en: 'Not now' },
} as const

/** Google 패널(v9) — 약관 동의 줄 · 버튼 · 안내. */
export const PANEL = {
  /** 약관 동의 줄 — '{terms}' · '{privacy}' 자리에 링크. */
  agree: {
    ko: '{terms} 및 {privacy}에 동의합니다.',
    en: 'I agree to the {terms} and the {privacy}.',
  },
  terms: { ko: '이용약관', en: 'Terms' },
  privacy: { ko: '개인정보 처리방침', en: 'Privacy Policy' },
  google: { ko: 'Google로 계속하기', en: 'Continue with Google' },
  kakao: { ko: '카카오로 계속하기', en: 'Continue with Kakao' },
  /** 동의 전 — 버튼이 막힌 이유(V9Button hint). */
  tickHint: { ko: '계속하려면 위 상자에 체크해 주세요.', en: 'Tick the box above to continue.' },
  /** 동의했는데 로그인 수단(providers)을 아직 못 받았을 때. */
  notReady: {
    ko: 'Google 로그인이 아직 준비되지 않았어요.',
    en: 'Google sign-in isn’t ready yet.',
  },
  inAppLabel: { ko: '인앱 브라우저', en: 'In-app browser' },
  pwaLabel: { ko: '설치한 앱', en: 'Installed app' },
  errorLabel: { ko: '로그인', en: 'Sign-in' },
} as const

/** /auth/signin 페이지. */
export const PAGE = {
  /** 상단 바 위치 표시. */
  bar: { ko: '로그인', en: 'Sign in' },
  eyebrow: { ko: '계정', en: 'Account' },
  /** 페이지 h1 — 메타 title 과 같은 말. */
  title: { ko: 'DestinyPal 로그인', en: 'Sign in to DestinyPal' },
  /** ?error= 로 돌아왔을 때(NextAuth 오류 코드는 /auth/error 가 자세히 다룬다). */
  errorDefault: {
    ko: '로그인을 마치지 못했어요. 다시 시도해 주세요.',
    en: 'Sign-in didn’t finish. Please try again.',
  },
} as const

/** /auth/error — @auth/core 가 ?error=<type> 으로 보내는 오류 페이지. */
export interface AuthErrorCopy {
  title: Bi
  body: Bi
}

export const AUTH_ERROR_PAGE = {
  eyebrow: { ko: '로그인 오류', en: 'Sign-in error' },
  retry: { ko: '다시 로그인', en: 'Try signing in again' },
  home: { ko: '홈으로', en: 'Back home' },
  code: { ko: '오류 코드', en: 'Error code' },
} as const

const ACCOUNT_NOT_LINKED: AuthErrorCopy = {
  title: { ko: '이미 가입된 이메일이에요', en: 'Email already in use' },
  body: {
    ko: '이 이메일은 이미 다른 방법으로 가입되어 있어요. 처음 가입할 때 쓰신 방법으로 로그인해 주세요.',
    en: 'This email is already registered with a different sign-in method. Please use the method you originally signed up with.',
  },
}

/**
 * 가장 흔한 type 은 "Configuration" — 진짜 설정 오류일 수도 있지만, OAuth 콜백 중 어댑터가 일시적
 * DB 실패로 throw 되면(서버리스 + Supabase 풀러 콜드/고갈) @auth/core 가 그걸 CallbackRouteError 로
 * 감싸 이 type 으로 떨어뜨린다. 실사용에선 대개 잠시 후 다시 시도하면 되는 문제라 영구 장애처럼
 * 보이지 않게 '잠시 후 다시 시도' 톤으로 쓴다.
 */
export const AUTH_ERRORS: Record<string, AuthErrorCopy> = {
  Configuration: {
    title: { ko: '잠시 문제가 있었어요', en: 'Something went wrong' },
    body: {
      ko: '일시적인 문제로 로그인을 마치지 못했어요. 잠시 후 다시 시도해 주세요. 계속 반복되면 잠깐 기다렸다가 다시 들어와 주세요.',
      en: 'We couldn’t finish signing you in due to a temporary issue. Please try again in a moment. If it keeps happening, wait a little and come back.',
    },
  },
  AccessDenied: {
    title: { ko: '접근이 거부되었어요', en: 'Access denied' },
    body: {
      ko: '이 계정으로는 로그인할 수 없어요. 다른 구글 계정으로 다시 시도해 주세요.',
      en: 'This account can’t sign in. Please try again with a different Google account.',
    },
  },
  Verification: {
    title: { ko: '링크가 만료되었어요', en: 'Link expired' },
    body: {
      ko: '인증 링크가 만료되었거나 이미 사용되었어요. 처음부터 다시 로그인해 주세요.',
      en: 'The sign-in link has expired or was already used. Please start the sign-in again.',
    },
  },
  OAuthAccountNotLinked: ACCOUNT_NOT_LINKED,
  AccountNotLinked: ACCOUNT_NOT_LINKED,
}

export const AUTH_ERROR_DEFAULT: AuthErrorCopy = {
  title: { ko: '로그인에 실패했어요', en: 'Sign-in failed' },
  body: {
    ko: '로그인 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.',
    en: 'Something went wrong while signing you in. Please try again in a moment.',
  },
}

/** 오류 코드 → 문구. 모르는 코드는 기본 문구(모든 오류는 다시 시도할 수 있다). */
export function authErrorCopy(code: string | null | undefined): AuthErrorCopy {
  return (
    (code && Object.prototype.hasOwnProperty.call(AUTH_ERRORS, code) && AUTH_ERRORS[code]) ||
    AUTH_ERROR_DEFAULT
  )
}

/** 화면에 오류 코드를 보일지 — @auth/core 의 type 처럼 영문자만(쿼리에 아무 글이나 와도 그대로 찍지 않게). */
export function displayableErrorCode(code: string | null | undefined): string | null {
  return code && /^[A-Za-z]{1,40}$/.test(code) ? code : null
}

/** 로그인 뒤 약관 동의 시트(LegalConsentModal) — PIPA 22조의2(만 14세) · 전상법 §13 ②. */
export const CONSENT = {
  eyebrow: { ko: '가입 동의', en: 'Account setup' },
  title: { ko: '이용 전 동의가 필요해요', en: 'Before you continue' },
  subtitle: {
    ko: 'DestinyPal 을 이용하시려면 아래 사항에 동의해 주세요.',
    en: 'Please confirm the items below to continue using DestinyPal.',
  },
  required: { ko: '(필수)', en: '(Required)' },
  termsLink: { ko: '이용약관', en: 'Terms of Service' },
  privacyLink: { ko: '개인정보처리방침', en: 'Privacy Policy' },
  /** '{link}' 자리에 약관 · 개인정보 링크. */
  agreeTo: { ko: '{link}에 동의합니다.', en: '{link} — I agree.' },
  age: { ko: '만 14세 이상입니다.', en: 'I am 14 years of age or older.' },
  submit: { ko: '동의하고 계속하기', en: 'Agree and continue' },
  submitting: { ko: '처리 중…', en: 'Submitting…' },
  errorLabel: { ko: '동의', en: 'Consent' },
  error: {
    ko: '동의 처리에 실패했어요. 잠시 후 다시 시도해 주세요.',
    en: 'Failed to record consent. Please try again in a moment.',
  },
} as const

/** '{key}' 자리표시자 채우기(문자열만). */
export function fillText(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

/** 문장을 글 조각과 '{key}' 자리로 나눈다 — 자리에 링크 · 굵은 글을 끼울 때(컴포넌트가 그린다). */
export type TemplatePart = { text: string } | { slot: string }

export function templateParts(template: string): TemplatePart[] {
  const parts: TemplatePart[] = []
  let last = 0
  for (const m of template.matchAll(/\{(\w+)\}/g)) {
    const at = m.index ?? 0
    if (at > last) parts.push({ text: template.slice(last, at) })
    parts.push({ slot: m[1] })
    last = at + m[0].length
  }
  if (last < template.length) parts.push({ text: template.slice(last) })
  return parts
}

/** 맥락 제목. compat 은 상대 이름이 있을 때만 이름을 넣는다. */
export function signInTitle(context: SignInContext, lang: Lang, partnerName?: string): string {
  if (context === 'compat') {
    const name = partnerName?.trim()
    return name
      ? fillText(pick(SIGNIN.title.compat, lang), { name })
      : pick(SIGNIN.title.compatPair, lang)
  }
  return pick(SIGNIN.title[context], lang)
}
