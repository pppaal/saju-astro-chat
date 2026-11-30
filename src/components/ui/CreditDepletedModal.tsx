'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useI18n } from '@/i18n/I18nProvider'
import { useModalDismiss, useModalTransition } from '@/hooks/useModalA11y'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { funnelSurfaceForPath } from '@/lib/metrics/funnelEvents'
import { recordCheckoutStarted } from '@/lib/metrics/funnelMarkers'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import styles from './CreditDepletedModal.module.css'

interface CreditDepletedModalProps {
  isOpen: boolean
  onClose: () => void
  remainingCredits?: number
  type?: 'depleted' | 'low'
}

export default function CreditDepletedModal({
  isOpen,
  onClose,
  remainingCredits = 0,
  type = 'depleted',
}: CreditDepletedModalProps) {
  const router = useRouter()
  const { t, locale } = useI18n()
  const { isVisible, isAnimating } = useModalTransition(isOpen)
  const trapRef = useFocusTrap(isOpen)
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  // 퍼널 계측(S0c) — 열릴 때마다 paywall.shown 한 번(어느 화면에서 떴는지만). 이번 열림의
  // 결말(구매 쪽으로 감 / 닫음)은 한 번만 센다 — 닫히는 애니메이션 중 두 번째 클릭은 무시.
  const openSettledRef = useRef(true)
  useEffect(() => {
    if (!isOpen) return
    openSettledRef.current = false
    trackFunnel('paywall.shown', {
      surface: funnelSurfaceForPath(
        typeof window === 'undefined' ? null : window.location.pathname
      ),
    })
  }, [isOpen])
  const settleOpen = useCallback(() => {
    if (openSettledRef.current) return false
    openSettledRef.current = true
    return true
  }, [])
  // 닫기(✕ · 나중에 · 바깥 클릭 · Esc) — 구매 없이 닫은 것만 paywall.dismissed.
  const dismiss = useCallback(() => {
    if (settleOpen()) trackFunnel('paywall.dismissed')
    onClose()
  }, [onClose, settleOpen])

  // 첫구매 한정 스타터팩 자격 — 모달이 열릴 때 1회 조회. 자격 있으면 인라인
  // 미끼 오퍼를 띄워 /pricing 평면그리드로 보내지 않고 피크 순간에 전환시킨다.
  // currency/amount 는 서버가 resolveCheckoutCurrency 로 확정해 내려준 값 —
  // /api/checkout 이 실제로 청구할 통화와 같다. 클라에서 locale 로 다시 고르면
  // USD Price 미설정 시 $1.99 표시 → ₩2,900 청구가 된다.
  const [starter, setStarter] = useState<{
    credits: number
    currency?: 'KRW' | 'USD'
    amount?: number
    krw: number
    usd: number
  } | null>(null)
  const [starterBusy, setStarterBusy] = useState(false)
  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    setStarter(null)
    fetch('/api/me/starter-eligibility', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        const pack = res?.data?.pack ?? res?.pack ?? null
        if (!cancelled && pack) setStarter(pack)
      })
      .catch(() => {
        /* 자격 조회 실패는 조용히 무시 — 일반 흐름으로 폴백 */
      })
    return () => {
      cancelled = true
    }
  }, [isOpen])

  // 결제 후 돌아올 URL 저장 — 경로뿐 아니라 쿼리(질문·생년월일 등)까지
  // 보존해야 결제 후 "그 자리"(보던 상담 화면)로 정확히 복귀한다.
  const saveReturnUrl = useCallback(() => {
    if (typeof window === 'undefined') return
    const currentPath = window.location.pathname
    if (currentPath !== '/pricing' && currentPath !== '/success') {
      localStorage.setItem('checkout_return_url', currentPath + window.location.search)
    }
  }, [])

  const handlePurchase = useCallback(() => {
    saveReturnUrl()
    onClose()
    router.push('/pricing')
  }, [onClose, router, saveReturnUrl])

  // 스타터팩 원클릭 — 평면그리드를 거치지 않고 바로 Stripe 체크아웃으로.
  const handleStarterCheckout = useCallback(async () => {
    if (starterBusy) return
    setStarterBusy(true)
    saveReturnUrl()
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ creditPack: 'starter' }),
      })
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
      const inner = (data?.data ?? data ?? {}) as Record<string, unknown>
      const url = typeof inner.url === 'string' ? inner.url : null
      if (url) {
        recordCheckoutStarted('starter', 'paywall')
        window.location.href = url
        return
      }
      // 자격 만료/설정 누락 등 — 일반 결제 흐름으로 폴백.
      handlePurchase()
    } catch {
      handlePurchase()
    } finally {
      setStarterBusy(false)
    }
  }, [starterBusy, saveReturnUrl, handlePurchase])

  const formatStarterPrice = () => {
    if (!starter) return ''
    // 서버가 통화를 내려줬으면 그걸 따른다(표시 == 청구). 구버전 응답
    // (currency 없음)만 기존 locale 기반 폴백 — KRW 가 기본 통화라 안전한 쪽.
    const currency = starter.currency ?? (locale === 'en' ? 'USD' : 'KRW')
    const amount = starter.amount ?? (currency === 'USD' ? starter.usd : starter.krw)
    return currency === 'USD' ? `$${amount.toFixed(2)}` : `₩${amount.toLocaleString()}`
  }

  // Esc 닫기 + body 스크롤 잠금 (공용 훅).
  useModalDismiss(isOpen, dismiss)

  if (!isVisible || !mounted) {
    return null
  }

  const isDepleted = type === 'depleted'

  // 문구는 credits.* 키(ko/en 쌍, src/i18n/locales/*/misc.json). 두 번째 인자(사전이 아직
  // 안 왔을 때의 폴백)는 영어 — 영어 사이트에서 한글이 새지 않게(S0a). 숫자는 {count} 자리에
  // 끼운다(t() 는 보간을 하지 않는다).
  const withCount = (text: string, count: number) => text.replace('{count}', String(count))

  const getTitle = () =>
    isDepleted
      ? t('credits.depleted.title', "You're out of credits")
      : t('credits.low.title', "You're running low on credits")

  const getDescription = () => (
    <p className={styles.mainDesc}>
      {isDepleted
        ? t(
            'credits.depleted.description',
            "You've used all your credits. Top up to keep asking questions."
          )
        : withCount(
            t('credits.low.description', 'You have {count} left. Top up to keep asking questions.'),
            remainingCredits
          )}
    </p>
  )

  // createPortal — 부모 트리에 transform/filter 가 걸려 있으면 position:fixed
  // 의 컨테이닝 블록이 viewport 가 아니라 그 부모가 돼서 모달이 화면 밖에
  // mount 되던 회귀 (ClarifierCardModal 과 동일 회귀, 같은 fix).
  return createPortal(
    <div
      ref={trapRef}
      className={`${styles.overlay} ${isAnimating ? styles.overlayVisible : ''}`}
      onClick={dismiss}
      role="dialog"
      aria-modal="true"
      aria-labelledby="credit-modal-title"
    >
      <div
        className={`${styles.modal} ${isAnimating ? styles.modalVisible : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 단일 골드 sparkle — depleted/low 둘 다 같은 아이콘, 컨테이너 톤만
            warning 일 때 옐로우 그라데이션으로 약간 강조. 옛 펄싱 링 3개
            제거 — 모달이 너무 시끄럽고 산만했음. */}
        <div
          className={`${styles.iconContainer} ${isDepleted ? '' : styles.warning}`}
          aria-hidden="true"
        >
          {isDepleted ? '✦' : '⚠'}
        </div>

        <h2 id="credit-modal-title" className={styles.title}>
          {getTitle()}
        </h2>

        <div className={styles.description}>{getDescription()}</div>

        <div className={styles.creditDisplay}>
          <div className={styles.creditIcon} aria-hidden="true">
            ✦
          </div>
          <div className={styles.creditInfo}>
            <span className={styles.creditLabel}>{t('credits.remaining', 'Credits left')}</span>
            <span className={`${styles.creditValue} ${isDepleted ? styles.empty : styles.low}`}>
              {remainingCredits}
              <span className={styles.creditUnit}>
                {remainingCredits === 1
                  ? t('credits.unitOne', 'credit')
                  : t('credits.unit', 'credits')}
              </span>
            </span>
          </div>
        </div>

        {starter && (
          <div className={styles.starterOffer}>
            <span className={styles.starterBadge}>
              {t('credits.starter.badge', 'First purchase only')}
            </span>
            <div className={styles.starterBody}>
              <div className={styles.starterInfo}>
                <span className={styles.starterTitle}>
                  {t('credits.starter.title', 'Starter pack')}
                </span>
                <span className={styles.starterMeta}>
                  {withCount(
                    t('credits.starter.meta', '{count} credits · the lowest-cost way to start'),
                    starter.credits
                  )}
                </span>
              </div>
              <button
                className={styles.starterButton}
                onClick={() => {
                  if (!starterBusy && settleOpen()) trackFunnel('paywall.starter_clicked')
                  void handleStarterCheckout()
                }}
                disabled={starterBusy}
                autoFocus
              >
                {starterBusy
                  ? t('common.loading', 'Loading…')
                  : `${formatStarterPrice()} ${t('credits.starter.cta', 'Start now')}`}
              </button>
            </div>
          </div>
        )}

        <div className={styles.buttons}>
          <button
            className={styles.purchaseButton}
            onClick={() => {
              // 옛 모달엔 팩 선택이 없다 — "크레딧 구매 / 모든 팩 보기"(→ /pricing)가 팩 쪽 선택이다.
              if (settleOpen()) trackFunnel('paywall.pack_clicked')
              handlePurchase()
            }}
            autoFocus={!starter}
          >
            <span className={styles.buttonIcon} aria-hidden="true">
              ✦
            </span>
            {starter
              ? t('credits.seeAllPacks', 'See all packs')
              : t('credits.purchase', 'Buy credits')}
          </button>
          <button className={styles.laterButton} onClick={dismiss}>
            {t('common.later', 'Later')}
          </button>
        </div>

        <button
          className={styles.closeButton}
          onClick={dismiss}
          aria-label={t('common.close', 'Close')}
        >
          ✕
        </button>
      </div>
    </div>,
    document.body
  )
}
