// What products, places, steps and windows are called, in Korean. The admin page shows these names and the AI reads
// them, so the reader finds in the table what the text talks about. Pure, no server import.
import { freeResult } from './leak'
import type {
  CardPlace,
  Count,
  LeakPair,
  SalesProduct,
  SalesStep,
  SiteStep,
  WindowKey,
} from './types'

export const PRODUCT_NAME: Record<SalesProduct, string> = {
  tarot: '타로',
  year: '2027 리포트',
  couple: '커플 리포트',
  counselor: '상담사',
  calendar: '캘린더',
}

export const PLACE_NAME: Record<CardPlace, string> = {
  calendar: '캘린더 결과 아래',
  couple: '커플 결과 아래',
  daily: '오늘의 타로 아래',
}

export const WINDOW_NAME: Record<WindowKey, string> = {
  today: '오늘',
  yesterday: '어제',
  last7: '지난 7일',
  prev7: '그 전 7일',
  last28: '지난 28일',
}

export const STEP_NAME: Record<SalesStep, string> = {
  came: '온 사람',
  got: '무료 결과를 본 사람',
  pressed: '다음 단계로 간 사람',
  signin: '로그인 창을 본 사람',
  stopped: '그날 로그인 안 한 사람',
  unclear: '로그인했는지 모르는 사람',
  inapp: '인스타그램 같은 앱 안이라 로그인이 막힌 사람',
  no_credits: '크레딧이 모자란 사람',
  checkout: '결제 창으로 간 사람',
  used: '크레딧을 쓴 사람',
  used_paid: '산 크레딧을 쓴 사람',
  sold: '팔린 팩 (건)',
}

export const SITE_NAME: Record<SiteStep, string> = {
  visitors: '온 사람',
  members: '새 회원',
  checkout: '결제 창으로 간 사람',
  buyers: '산 사람',
  sales: '팔린 팩 (건)',
  cents: '들어온 돈',
}

/** Who stands before and after a pair of the leak rule. */
export function leakPeople(
  at: LeakPair,
  product: SalesProduct,
  counts: Record<SalesStep, Count>
): { from: string; to: string } {
  switch (at) {
    case 'got':
      return { from: STEP_NAME.came, to: STEP_NAME.got }
    case 'pressed':
      // A product without a counted free result is compared with everybody who came.
      return {
        from: STEP_NAME[freeResult(product, counts) === 'none' ? 'came' : 'got'],
        to: STEP_NAME.pressed,
      }
    case 'signin':
      // Whom we cannot follow is left out of both numbers.
      return {
        from: counts.unclear ? '로그인했는지 아는 사람' : STEP_NAME.signin,
        to: '로그인한 사람',
      }
    case 'checkout':
      return { from: STEP_NAME.no_credits, to: STEP_NAME.checkout }
  }
}
