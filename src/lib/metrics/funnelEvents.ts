/**
 * 퍼널 이벤트 allowlist — 단일 출처(SSOT).
 *
 * /api/track/funnel 의 z.enum 과 클라이언트 비콘(trackFunnel)의 FunnelEvent 타입이 이
 * 한 배열에서 나온다. 예전엔 두 파일이 같은 목록을 따로 들고 "동일하게 유지" 주석으로만
 * 묶여 있었다. 새 단계는 여기에만 추가한다 — 카디널리티 폭주를 막는 고정 목록이다.
 *
 * 라벨(pack · surface · cards)도 여기서 정한다 — 고정 값 목록과 이벤트별 허용 키뿐이다.
 * 사용자 텍스트 · 출생 정보 · 이메일 · 세션/주문 id 같은 PII 나 고유값은 싣지 않는다.
 *
 * 클라이언트·서버 공용(서버 전용 import 금지).
 */

import { CREDIT_PACKS, type CreditPackType } from '@/lib/config/pricing'

export const FUNNEL_EVENTS = [
  // 무료 리포트·궁합 결과 화면과 상담사 CTA.
  'integrated_report.viewed',
  'integrated_report.counselor_cta',
  'compat_free.report_viewed',
  'compat_free.counselor_cta',
  'referral.link_clicked',
  // 추천 루프 시작점 — 무료 결과 화면에서 "친구 초대" 버튼 클릭.
  // invite_clicked → (친구) link_clicked → 첫 결제 보상으로 루프를 계측.
  'referral.invite_clicked',
  // 바이럴 루프 계측 — 공유 의도(클릭)부터 초대 랜딩→프리필→결과 완주까지.
  // k(바이럴 계수) = share_clicked→(서버 share.created)→invite_landed→invite_converted.
  'compat_free.share_clicked',
  // 공유 경로 분리 — 링크 공유(재유입 큰 경로) vs 이미지 저장/공유를 따로 잰다.
  'compat_free.share_link',
  'compat_free.share_image',
  'compat_free.invite_landed',
  'compat_free.invite_prefilled',
  'compat_free.invite_converted',
  'integrated_report.share_clicked',
  // 리포트 바이럴 루프 — 공유 링크(/r)로 온 친구가 리포트 랜딩→자기 리포트 완주.
  // k_report = share_clicked→invite_landed→invite_converted(궁합과 대칭).
  'integrated_report.invite_landed',
  'integrated_report.invite_converted',
  // /destiny 인생유형 공유 — 링크(재유입 큰 경로) vs 이미지 카드(스토리용)를 분리 계측.
  'destiny.share_link',
  'destiny.share_image',
  // v9 홈 — 주 CTA, 출생 정보 저장, 로그인, Explore 행 클릭(제품별).
  'home.cta_clicked',
  'home.birth_saved',
  'home.signin_clicked',
  'home.explore.life',
  'home.explore.calendar',
  'home.explore.tarot',
  'home.explore.compat',
  'home.explore.report',
  'home.explore.counselor',
  // 홈 카드 바로 다음의 상담사 CTA(오너 결정 1 — 고정 입력창을 대신한 유료 진입).
  'home.counselor_cta',
  // v9 인생 흐름(/destiny)·캘린더 — 유료 상담사로 가는 CTA.
  'destiny.counselor_cta',
  'calendar.counselor_cta',
  // 돈 경로 기준선(S0c, brief §2 'How we'll know') — v9 이식 전에 지금 화면을 잰다.
  // 요금제 → 팩 선택 → 체크아웃 시작 → (Stripe) → 크레딧 도착 / 취소 복귀.
  'pricing.viewed',
  'pricing.pack_clicked',
  'checkout.started',
  'checkout.cancel_returned',
  'checkout.credits_arrived',
  // 크레딧 소진 모달(페이월) — 노출 · 스타터 원클릭 · 팩 보기 · 닫기.
  'paywall.shown',
  'paywall.starter_clicked',
  'paywall.pack_clicked',
  'paywall.dismissed',
  // 로그인 모달 — 노출과, 그 모달에서 시작한 로그인의 완료.
  'signin.shown',
  'signin.completed',
  // 상담사 첫 질문 · 이어서 물어보기 칩, 타로 스프레드 선택, 궁합 비교 제출.
  'counselor.first_message',
  'counselor.suggested_chip',
  'tarot.spread_selected',
  'compat.compare_submitted',
] as const

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number]

// ---- 라벨 -----------------------------------------------------------------

/** 팩 id — pricing.ts(SSOT)의 팩 목록 그대로. 크기·가격은 싣지 않는다(id 만). */
export const FUNNEL_PACKS = Object.keys(CREDIT_PACKS) as [CreditPackType, ...CreditPackType[]]

/**
 * 어느 화면/표면에서 일어났나. 페이지 표면(home…pricing)은 경로에서 정하고
 * (funnelSurfaceForPath), 'paywall' 은 크레딧 소진 모달 자체(체크아웃이 거기서 시작됨)다.
 */
export const FUNNEL_SURFACES = [
  'home',
  'life',
  'calendar',
  'counselor',
  'compat',
  'compat_free',
  'tarot',
  'report',
  'pricing',
  'paywall',
  'other',
] as const

export type FunnelSurface = (typeof FUNNEL_SURFACES)[number]

/** 스프레드 장수 상한 — 라벨 카디널리티를 1..10 으로 묶는다(켈틱 크로스 10장). */
export const FUNNEL_MAX_CARDS = 10

export interface FunnelLabelValues {
  pack: CreditPackType
  surface: FunnelSurface
  cards: number
}

export type FunnelLabelKey = keyof FunnelLabelValues

/**
 * 이벤트별 허용 라벨 키. 서버는 여기 없는 키를 버린다 — 이벤트마다 시계열 수가
 * 몇 개(팩 6 × 표면 몇 개)로 묶여서, 익명 호출자가 라벨 조합으로 시리즈 상한을
 * 채울 수 없다. 여기 없는 이벤트는 라벨 없이 `funnel.<event>` 하나만 센다.
 */
const FUNNEL_EVENT_LABELS = {
  'pricing.pack_clicked': ['pack'],
  'checkout.started': ['pack', 'surface'],
  'checkout.cancel_returned': ['pack', 'surface'],
  'checkout.credits_arrived': ['pack', 'surface'],
  'paywall.shown': ['surface'],
  'paywall.pack_clicked': ['pack'],
  'signin.shown': ['surface'],
  'signin.completed': ['surface'],
  'counselor.first_message': ['surface'],
  'counselor.suggested_chip': ['surface'],
  'tarot.spread_selected': ['cards'],
  'compat.compare_submitted': ['surface'],
} as const satisfies Partial<Record<FunnelEvent, readonly FunnelLabelKey[]>>

type LabeledEvent = keyof typeof FUNNEL_EVENT_LABELS

/** 이벤트 E 가 받는 라벨 — 허용 키만, 전부 선택(모르는 값은 빼고 보낸다). */
export type FunnelLabelsFor<E extends FunnelEvent> = E extends LabeledEvent
  ? Partial<Pick<FunnelLabelValues, (typeof FUNNEL_EVENT_LABELS)[E][number]>>
  : never

export type FunnelLabels = Partial<FunnelLabelValues>

export function isFunnelPack(value: unknown): value is CreditPackType {
  return typeof value === 'string' && (FUNNEL_PACKS as readonly string[]).includes(value)
}

export function isFunnelSurface(value: unknown): value is FunnelSurface {
  return typeof value === 'string' && (FUNNEL_SURFACES as readonly string[]).includes(value)
}

/**
 * 이벤트가 허용하는 라벨만 남긴다(서버 집계 직전 · 값은 이미 검증됨).
 * 남는 게 없으면 undefined — 라벨 없는 기존 카운터와 같은 시리즈가 된다.
 */
export function pickFunnelLabels(
  event: FunnelEvent,
  labels: FunnelLabels
): FunnelLabels | undefined {
  const allowed: readonly FunnelLabelKey[] =
    (FUNNEL_EVENT_LABELS as Partial<Record<FunnelEvent, readonly FunnelLabelKey[]>>)[event] ?? []
  const out: FunnelLabels = {}
  for (const key of allowed) {
    const value = labels[key]
    if (value !== undefined) (out as Record<string, unknown>)[key] = value
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/**
 * 경로 → 표면. 로그인 모달 · 페이월처럼 어느 화면에서든 뜨는 오버레이가 "어디서
 * 떴나"를 라벨로 남길 때 쓴다. 경로 전체(쿼리 · 토큰)는 보내지 않고 이 값만 보낸다.
 */
export function funnelSurfaceForPath(pathname: string | null | undefined): FunnelSurface {
  const path = (pathname ?? '').split(/[?#]/)[0]
  if (!path) return 'other'
  const under = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`)
  if (path === '/') return 'home'
  if (under('/destiny-counselor')) return 'counselor'
  if (under('/compatibility/free')) return 'compat_free'
  if (under('/compatibility')) return 'compat'
  if (under('/tarot')) return 'tarot'
  if (under('/pricing')) return 'pricing'
  if (under('/calendar')) return 'calendar'
  if (under('/destiny')) return 'life'
  if (under('/integrated-report')) return 'report'
  return 'other'
}
