// What products, places, steps and windows are called, in Korean. The admin page shows these names and the AI reads
// them, so the reader finds in the table what the text talks about. Pure, no server import.
import { freeResult } from './leak'
import type {
  Count,
  FixedWhat,
  Label,
  LabelStep,
  LeakPair,
  PayFault,
  Place,
  SalesProduct,
  SalesStep,
  SiteStep,
  Verdict,
  VerdictBecause,
  WindowKey,
} from './types'

export const PRODUCT_NAME: Record<SalesProduct, string> = {
  tarot: '타로',
  year: '2027 리포트',
  couple: '커플 리포트',
  counselor: '상담사',
  calendar: '캘린더',
}

export const PLACE_NAME: Record<Place, string> = {
  calendar: '캘린더 결과 아래',
  couple: '커플 결과 아래',
  daily: '오늘의 타로 아래',
  post_goal: '글이 데려가는 곳',
  post_example: '하루 한 장 예시 그림',
  year_top: '2027 무료 결과 맨 위',
}

/** Where somebody came from. */
export const LABEL_NAME: Record<Label, string> = {
  toon_tarot: '타로 만화',
  toon_animals: '띠 만화',
  toon_sky: '행성 만화',
  product_year: '2027 예시 그림',
  product_calendar: '캘린더 예시 그림',
  product_couple: '커플 예시 그림',
  product_card: '오늘의 카드 예시 그림',
  bio: '프로필 링크',
  search: '검색',
  other: '다른 곳',
  none: '어디서 왔는지 모름',
}

export const LABEL_STEP_NAME: Record<LabelStep, string> = {
  came: '온 사람',
  got: '무료 결과를 본 사람',
  pressed: '유료 버튼을 누른 사람',
  signin: '로그인 창을 본 사람',
  checkout: '결제 창으로 간 사람',
  sold: '같은 날 팔린 팩 (건)',
}

export const VERDICT_NAME: Record<Verdict, string> = {
  more: '늘었어요',
  fewer: '줄었어요',
  cannot_tell: '아직 몰라요',
  too_few: '사람이 너무 적어요',
}

/** Only for 'cannot_tell'. */
export const VERDICT_WHY: Record<VerdictBecause, string> = {
  numbers: '차이가 우연일 수 있어요.',
  overlap: '같은 때에 다른 것도 바뀌었어요.',
  nothing_before: '전에는 이런 게 없어서 비교할 수 없어요.',
}

/** Changes of the machine that are no lever. */
export const FIXED_NAME: Record<FixedWhat, string> = {
  threads_places: '쓰레드에 하루 다섯 자리를 써요.',
  follow_reason: '새 만화 글 끝에 다음 만화가 있다고 적어요.',
  look_release: 'AI가 그림을 보고 괜찮으면 만화를 올려요.',
  text_stopped: '하루 한 번 쓰는 글을 멈췄어요. 만화보다 훨씬 적게 봤어요.',
}

export const PAY_FAULT_NAME: Record<PayFault, string> = {
  price_missing: '가격이 없어요.',
  currency: '돈 단위가 달라요.',
  amount: '가격이 우리 표와 달라요.',
  price_off: '가격이 꺼져 있어요.',
  test_mode: '진짜 결제가 아니라 시험 상태예요.',
  wallet_off: '애플페이나 구글페이가 꺼져 있어요.',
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
  inapp: '앱 안이라 로그인이 막혔거나 브라우저로 연 사람',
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
