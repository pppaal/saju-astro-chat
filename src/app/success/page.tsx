'use client'

import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { PageLoading } from '@/components/site/PageLoading'
import { useI18n } from '@/i18n/I18nProvider'
import { CREDIT_PACKS, type CreditPackType } from '@/lib/config/pricing'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
import { claimOnce } from '@/lib/metrics/claimOnce'
import {
  buildGa4Purchase,
  findRecentPurchaseRowId,
  ga4PurchaseRowOnceKey,
  sendGa4PurchaseOnce,
} from '@/lib/analytics/ga4Purchase'
import { NoPaymentView, PaymentView } from './PaymentView'
import type { PaymentPhase } from './words'

// 팩별 지급 크레딧 수는 pricing.ts(SSOT)에서 도출한다. 예전엔 이 파일에 로컬
// 복제본을 두었는데 SSOT 와 어긋나(standard 40 vs 30, plus 100 vs 70 등) webhook
// 이 실제로 지급한 양과 polling 기대치가 영원히 불일치 → 정상 결제에도 "처리 중"
// 무한 정체 + 틀린 "+N 크레딧" 표기가 발생했다.
function packCredits(pack: string | null): number | null {
  if (pack && pack in CREDIT_PACKS) {
    return CREDIT_PACKS[pack as CreditPackType].credits
  }
  return null
}

// Webhook 처리 polling — Stripe → 우리 서버 webhook → DB UserCredits 업데이트
// 까지 보통 1~5초. 결제 직후 redirect 가 webhook 보다 빠르면 success 페이지가
// 크레딧 0 인 상태로 잠깐 보였다. 이전엔 update() 1 회만 부르고 끝나서 사용자가
// "결제했는데 안 들어옴" 으로 보고. 이제 1.5s × 15 회 = 약 22.5s polling 으로
// 도착 시점에 +N 크레딧 시각화 + 다른 탭/위젯에 credit-update 이벤트 broadcast.
const POLL_INTERVAL_MS = 1500
const POLL_MAX_ATTEMPTS = 15

// GA 스크립트가 늦게 뜨는 경우 purchase 전송 대기 — 0.5s × 20 = 최대 10초.
const GA4_WAIT_MS = 500
const GA4_WAIT_TRIES = 20
// 실결제 행 확인 — 잔액이 처음부터 충분해 webhook 보다 먼저 'arrived' 가 된 경우를 위해
// 행이 생길 때까지 잠시 다시 본다. 1.5s × 8 = 약 12초.
const PURCHASE_LOOKUP_MS = 1500
const PURCHASE_LOOKUP_TRIES = 8

// 주문번호 표시용 — Stripe session id (cs_live_...) 그대로 노출하면 길고
// 내부 식별자 느낌이라, 끝 12자만 대문자로 잘라서 사용자가 CS 문의 시 우리
// 측에서 검색 가능한 정도로 단축.
function formatOrderRef(sessionId: string): string {
  const tail = sessionId.slice(-12).toUpperCase()
  return tail.match(/.{1,4}/g)?.join('-') ?? tail
}

function SuccessContent() {
  const { locale } = useI18n()
  const { data: session, status, update } = useSession()
  const searchParams = useSearchParams()
  const sessionId = searchParams?.get('session_id') ?? null
  const pack = searchParams?.get('pack') ?? null
  const expectedCredits = packCredits(pack)
  const [returnUrl, setReturnUrl] = useState<string | null>(null)
  const [sessionRefreshed, setSessionRefreshed] = useState(false)
  const [pollPhase, setPollPhase] = useState<PaymentPhase>('waiting')
  // 도착 직후 화면에 보여줄 잔액 (선택사항 — null 이면 그냥 "도착" 상태만)
  const [arrivedTotal, setArrivedTotal] = useState<number | null>(null)
  const pollStartedRef = useRef(false)

  // Stripe 결제 후 돌아왔을 때 세션 새로고침 (한 번)
  useEffect(() => {
    if (status === 'loading') return
    if (sessionRefreshed) return
    update()
      .then(() => setSessionRefreshed(true))
      .catch(() => setSessionRefreshed(true))
  }, [status, sessionRefreshed, update])

  // 결제 길목 계측 — 결제 성공 페이지 도착(Stripe 세션 id 당 1회). 세션 id 는 이 기기의
  // 중복 방지 표시에만 쓰고 이벤트에는 싣지 않는다(팩 id 만).
  // 로그인한 사람만 센다 — 아무 session_id 나 붙인 주소를 로그인 없이 열면 결제가 없는데도 이벤트가
  // 쌓였다(실사이트 점검). 진짜 결제는 로그인 상태에서만 시작되고, 돌아와도 같은 브라우저 세션이다.
  useEffect(() => {
    if (!sessionId || status !== 'authenticated') return
    if (!claimOnce(`dp:success-event:${sessionId}`)) return
    trackFunnelEvent('checkout_returned_success', {
      source: 'success_page',
      pack: pack && pack in CREDIT_PACKS ? (pack as CreditPackType) : undefined,
    })
  }, [sessionId, pack, status])

  // GA4 'purchase' — 크레딧 도착 표시(아래 polling 의 'arrived') 뒤, 실결제 행이 확인될 때만
  // 1회(실결제 행 id 당 + Stripe 세션 id 당). 값은 ?pack= 의 pricing.ts 정가(USD).
  // 'arrived' 는 결제 증명이 아니다 — 잔액이 처음부터 팩 크레딧 이상이면 첫 조회에서 바로
  // 'arrived' 라, 손으로 친 /success?session_id=cs_live_…&pack=… 도 통과한다. 그래서 읽기
  // 전용 /api/me/purchases 에 방금(30분 안) 지급된 이 팩의 실결제 행이 있어야 보낸다
  // (findRecentPurchaseRowId). gtag 는 GA 스크립트(afterInteractive)·동의 후에만 생기므로
  // 잠시 기다렸다 보내고, 끝내 없으면 보내지 않는다.
  useEffect(() => {
    if (pollPhase !== 'arrived') return
    const params = buildGa4Purchase(sessionId, pack)
    if (!params) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    let gaTries = 0
    const sendWhenGaReady = (rowId: string) => {
      if (cancelled) return
      const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag
      // 행 id 표시를 먼저 — 이미 센 결제면 세션 id 표시를 남기지 않고 멈춘다.
      const claim = (key: string) => claimOnce(ga4PurchaseRowOnceKey(rowId)) && claimOnce(key)
      const result = sendGa4PurchaseOnce(params, { gtag, claim })
      if (result === 'no-gtag' && ++gaTries < GA4_WAIT_TRIES) {
        timer = setTimeout(() => sendWhenGaReady(rowId), GA4_WAIT_MS)
      }
    }

    let lookups = 0
    const findRow = async () => {
      if (cancelled) return
      let rowId: string | null = null
      try {
        const res = await fetch('/api/me/purchases', { cache: 'no-store' })
        if (res.ok) rowId = findRecentPurchaseRowId(await res.json().catch(() => null), pack)
      } catch {
        /* 확인 실패 — 다시 보거나, 끝내 못 보면 보내지 않는다 */
      }
      if (cancelled) return
      if (rowId) {
        sendWhenGaReady(rowId)
        return
      }
      if (++lookups < PURCHASE_LOOKUP_TRIES) {
        timer = setTimeout(() => void findRow(), PURCHASE_LOOKUP_MS)
      }
    }
    void findRow()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [pollPhase, sessionId, pack])

  // localStorage 에서 returnUrl 가져오기
  useEffect(() => {
    const savedReturnUrl = localStorage.getItem('checkout_return_url')
    if (savedReturnUrl) {
      setReturnUrl(savedReturnUrl)
      localStorage.removeItem('checkout_return_url')
    }
  }, [])

  // 크레딧 polling — webhook 처리될 때까지 대기.
  useEffect(() => {
    if (status !== 'authenticated') return
    if (!sessionId) return
    if (pollStartedRef.current) return
    pollStartedRef.current = true

    let cancelled = false
    let baseline: number | null = null
    let attempt = 0
    let timer: ReturnType<typeof setTimeout> | null = null

    const readRemaining = (json: unknown): number | null => {
      // /api/me/credits 가 withApiMiddleware 봉투(data.credits) 또는 직접 형태
      // (credits) 둘 다 응답할 수 있어 양쪽 다 시도.
      const obj = (json ?? {}) as Record<string, unknown>
      const inner = (obj.data ?? obj) as Record<string, unknown>
      const credits = inner.credits as Record<string, unknown> | undefined
      const remaining = credits?.remaining
      return typeof remaining === 'number' ? remaining : null
    }

    const finish = (remaining: number) => {
      setArrivedTotal(remaining)
      setPollPhase('arrived')
      // 헤더의 CreditBadge 등 다른 위젯도 즉시 갱신.
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('credit-update'))
      }
    }

    const poll = async () => {
      if (cancelled) return
      try {
        const res = await fetch('/api/me/credits', { cache: 'no-store' })
        if (res.ok) {
          const json = await res.json().catch(() => null)
          const remaining = readRemaining(json)
          if (typeof remaining === 'number') {
            if (baseline === null) {
              // 첫 fetch — baseline 설정. 첫 fetch 가 이미 expectedCredits
              // 이상이면 webhook 이 이미 처리된 것 → 즉시 도착 처리.
              baseline = remaining
              if (expectedCredits && remaining >= expectedCredits) {
                finish(remaining)
                return
              }
            } else {
              const reachedExpected = expectedCredits
                ? remaining >= baseline + expectedCredits
                : remaining > baseline
              if (reachedExpected) {
                finish(remaining)
                return
              }
            }
          }
        }
      } catch {
        /* network blip — keep trying */
      }

      attempt += 1
      if (attempt >= POLL_MAX_ATTEMPTS) {
        if (!cancelled) setPollPhase('timeout')
        return
      }
      if (!cancelled) {
        timer = setTimeout(poll, POLL_INTERVAL_MS)
      }
    }

    void poll()

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [status, sessionId, expectedCredits])

  // 결제 세션 id 없이 주소를 직접 연 경우(북마크·뒤로 가기·다른 브라우저) — 확인할 결제가
  // 없으니 "처리 중" 스피너·"결제됐어요"·영수증 안내를 띄우지 않는다(표시만 바꾼다 — polling 은
  // 원래부터 session_id 가 있어야 돈다). 진짜 결제 직후엔 Stripe 가 항상 session_id 를 붙여 보낸다.
  // 로그인하지 않은 채 session_id 붙은 주소를 연 경우도 같다 — 잔액을 볼 수 없으니 "결제됐어요"·영수증
  // 안내 대신 중립 화면(실사이트 점검: 아무 문자열이나 붙이면 결제 완료로 보였다). 진짜 구매자가 다른
  // 브라우저로 돌아온 드문 경우에도 이 화면의 안내(크레딧은 자동으로 들어가요 · 로그인하면 잔액)가 맞다.
  if (!sessionId || status === 'unauthenticated') {
    return <NoPaymentView locale={locale} />
  }

  return (
    <PaymentView
      locale={locale}
      phase={pollPhase}
      pack={pack}
      credits={expectedCredits}
      balance={arrivedTotal}
      orderRef={formatOrderRef(sessionId)}
      receiptEmail={session?.user?.email?.trim() || null}
      returnUrl={returnUrl}
    />
  )
}

export default function SuccessPage() {
  return (
    <Suspense fallback={<PageLoading title={{ en: 'Your payment', ko: '결제' }} action={null} />}>
      <SuccessContent />
    </Suspense>
  )
}
