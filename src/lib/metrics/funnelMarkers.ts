/**
 * 페이지를 건너는 퍼널 단계의 탭 표식 — Stripe · Google OAuth 처럼 다른 사이트를 거쳐
 * 돌아오는 단계는 "출발"과 "도착"이 서로 다른 페이지 로드라서, 출발할 때 sessionStorage
 * (같은 탭에만, 탭을 닫으면 사라짐)에 작은 표식을 남기고 돌아온 쪽이 한 번 꺼내 쓴다.
 *
 *   checkout.started → (Stripe) → /success: checkout.credits_arrived
 *                               → 다른 곳: checkout.cancel_returned
 *   signin.shown → Google 버튼 → (OAuth) → 인증됨: signin.completed
 *
 * 표식에는 팩 id · 표면 · 시각만 담는다(PII 없음). 서버로 보내는 건 trackFunnel 의 라벨뿐이고
 * 시각은 만료 판단에만 쓴다. 저장소가 막힌 브라우저에선 조용히 아무것도 하지 않는다.
 *
 * 동의: 비콘 자체는 기존 퍼널 이벤트와 같은 경로(쿠키 · 식별자 없는 익명 카운터)로 간다.
 * 기기에 남기는 이 표식만은 분석 배너에서 '거부'를 고른 사람에겐 쓰지 않는다 — 그 경우
 * 페이지를 건너는 단계(취소 복귀 · 로그인 완료 · 도착 라벨/중복 방지)만 빠진다.
 */

import type { CreditPackType } from '@/lib/config/pricing'
import { isFunnelPack, isFunnelSurface, type FunnelSurface } from './funnelEvents'
import { trackFunnel } from './trackFunnel'

const CHECKOUT_KEY = 'dp_funnel_checkout'
const SIGNIN_KEY = 'dp_funnel_signin'
const ARRIVED_KEY = 'dp_funnel_arrived'

/**
 * 표식 수명 — 이보다 오래된 표식은 버린다(결제창을 열어 두고 한참 뒤 다른 경로로 온
 * 경우를 취소 복귀로 세지 않게). Stripe 결제창 · 구글 로그인은 보통 몇 분이면 끝난다.
 */
const FUNNEL_MARKER_TTL_MS = 60 * 60 * 1000

export interface FunnelMarker {
  pack?: CreditPackType
  surface?: FunnelSurface
}

/**
 * 분석 동의 저장 키 — ConsentContext 의 STORAGE_KEY 와 같은 값(영속 키라 바뀌지 않는다).
 * lib 은 contexts 를 import 하지 않으므로 값을 여기 둔다(funnelMarkers.test 가 둘을 묶는다).
 */
const CONSENT_STORAGE_KEY = 'destinypal-consent'

/** 배너에서 분석을 거부했으면 false — 표식을 쓰지도 읽지도 않는다. 모르면(새 방문자) true. */
function markersAllowed(): boolean {
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY) !== 'denied'
  } catch {
    return true
  }
}

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !markersAllowed()) return null
    return window.sessionStorage
  } catch {
    return null
  }
}

function writeMarker(key: string, marker: FunnelMarker, now: number): void {
  try {
    storage()?.setItem(key, JSON.stringify({ ...marker, ts: now }))
  } catch {
    /* 저장소 가득 참 · 차단 — 계측만 빠진다 */
  }
}

/** 표식을 꺼내고 지운다. 없거나 · 깨졌거나 · 만료면 null. 값은 고정 목록으로 다시 검증. */
function takeMarker(key: string, now: number): FunnelMarker | null {
  const store = storage()
  if (!store) return null
  let raw: string | null = null
  try {
    raw = store.getItem(key)
    if (raw !== null) store.removeItem(key)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const ts = typeof parsed.ts === 'number' ? parsed.ts : NaN
    if (!Number.isFinite(ts) || now - ts > FUNNEL_MARKER_TTL_MS || ts - now > 60_000) return null
    const marker: FunnelMarker = {}
    if (isFunnelPack(parsed.pack)) marker.pack = parsed.pack
    if (isFunnelSurface(parsed.surface)) marker.surface = parsed.surface
    return marker
  } catch {
    return null
  }
}

/**
 * Stripe 로 보내기 직전에 부른다 — `checkout.started {pack, surface}` 를 쏘고 복귀 표식을 남긴다.
 * 체크아웃 URL 을 실제로 받았을 때만 부를 것(실패한 요청은 시작으로 세지 않는다).
 */
export function recordCheckoutStarted(
  pack: CreditPackType,
  surface: FunnelSurface,
  now: number = Date.now()
): void {
  trackFunnel('checkout.started', { pack, surface })
  writeMarker(CHECKOUT_KEY, { pack, surface }, now)
}

/** 체크아웃 복귀 표식을 꺼낸다(1회). /success 와 취소 복귀 감지가 쓴다. */
export function takeCheckoutMarker(now: number = Date.now()): FunnelMarker | null {
  return takeMarker(CHECKOUT_KEY, now)
}

/**
 * 페이지 로드(또는 bfcache 복원) 때 부른다 — 체크아웃 표식이 남은 채 /success 가 아닌 곳에
 * 왔다면 결제를 끝내지 않고 돌아온 것이다(Stripe 의 취소 링크 → /pricing, 브라우저 뒤로가기).
 * 세었으면 true. /success 는 표식을 스스로 꺼내므로 여기선 건드리지 않는다.
 */
export function recordCheckoutCancelReturn(pathname: string, now: number = Date.now()): boolean {
  if (pathname === '/success' || pathname.startsWith('/success/')) return false
  const marker = takeCheckoutMarker(now)
  if (!marker) return false
  trackFunnel('checkout.cancel_returned', marker)
  return true
}

/** 로그인 모달의 구글 버튼이 OAuth 로 떠나기 직전에 부른다. */
export function markSigninStarted(surface: FunnelSurface, now: number = Date.now()): void {
  writeMarker(SIGNIN_KEY, { surface }, now)
}

/** 인증이 확인된 뒤 한 번 꺼낸다 — 있으면 그 로그인은 모달에서 시작한 것이다. */
export function takeSigninMarker(now: number = Date.now()): FunnelMarker | null {
  return takeMarker(SIGNIN_KEY, now)
}

/**
 * 같은 결제를 두 번 세지 않는다 — /success 를 새로고침해도 credits_arrived 는 한 번.
 * 키(Stripe 세션 id)는 이 탭의 sessionStorage 에만 남고 서버로 가지 않는다.
 * 처음이면 true, 이미 셌으면 false. 저장소가 막혀 있거나 분석을 거부했으면 true(로드마다 센다).
 */
export function claimArrivalOnce(key: string): boolean {
  const store = storage()
  if (!store) return true
  try {
    if (store.getItem(ARRIVED_KEY) === key) return false
    store.setItem(ARRIVED_KEY, key)
  } catch {
    /* 기록 실패 — 이번 한 번은 센다 */
  }
  return true
}
