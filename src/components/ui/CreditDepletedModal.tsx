'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useI18n } from '@/i18n/I18nProvider'
import { useModalDismiss, useModalTransition } from '@/hooks/useModalA11y'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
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

  // 첫구매 한정 스타터팩 자격 — 모달이 열릴 때 1회 조회. 자격 있으면 인라인
  // 미끼 오퍼를 띄워 /pricing 평면그리드로 보내지 않고 피크 순간에 전환시킨다.
  const [starter, setStarter] = useState<{ credits: number; krw: number; usd: number } | null>(null)
  const [starterBusy, setStarterBusy] = useState(false)
  // 계측용 — 제안이 보인 모달 종류(소진/부족). 자격 조회 effect 가 isOpen 에만 반응하게 ref 로.
  const typeRef = useRef(type)
  typeRef.current = type
  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    setStarter(null)
    fetch('/api/me/starter-eligibility', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        const pack = res?.data?.pack ?? res?.pack ?? null
        if (!cancelled && pack) {
          setStarter(pack)
          trackFunnelEvent('starter_offer_shown', {
            source: typeRef.current === 'low' ? 'modal_low' : 'modal_depleted',
            pack: 'starter',
          })
        }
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
    trackFunnelEvent('starter_offer_clicked', { source: 'modal', pack: 'starter' })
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
        // 결제 길목 계측 — Stripe 로 보내기 직전(keepalive 라 이동 중에도 전송).
        trackFunnelEvent('checkout_started', { source: 'modal', pack: 'starter' })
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

  const formatStarterPrice = () =>
    locale === 'en' && starter ? `$${starter.usd.toFixed(2)}` : `₩${starter?.krw.toLocaleString()}`

  // Esc 닫기 + body 스크롤 잠금 (공용 훅).
  useModalDismiss(isOpen, onClose)

  if (!isVisible || !mounted) {
    return null
  }

  const isDepleted = type === 'depleted'

  // 문구는 en/ko 사전(credits.* · common.*)에 있다. 인라인 fallback 은 사전 로드 전에만 쓰이므로
  // 영어로 둔다 — 한국어 fallback 은 영어 사용자에게 그대로 새어 나갔다.
  // '부족' 모드는 아직 쓸 크레딧이 있는 사람(예: 무료 질문 1개 남음 안내)에게 열린다 —
  // 막힌 것처럼 말하지 않고 남은 수를 단·복수 맞춰 그대로, 경고 아이콘 없이.
  const getTitle = () =>
    isDepleted
      ? t('credits.depleted.title', "You're out of credits")
      : remainingCredits === 1
        ? t('credits.low.titleOne', 'You have 1 credit left')
        : t('credits.low.title', 'You have {count} credits left').replace(
            '{count}',
            String(remainingCredits)
          )

  const getDescription = () => (
    <p className={styles.mainDesc}>
      {isDepleted
        ? t(
            'credits.depleted.description',
            "You've used all your credits. Top up to keep getting readings and counseling."
          )
        : t(
            'credits.low.description',
            'You can keep going with what you have. If you want more for later, the options are below.'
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
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="credit-modal-title"
    >
      <div
        className={`${styles.modal} ${isAnimating ? styles.modalVisible : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 단일 골드 sparkle — depleted/low 둘 다 같은 아이콘·같은 톤. '부족'은 아직 쓸
            크레딧이 있는 상태라 경고(⚠·옐로우)로 겁주지 않는다. 옛 펄싱 링 3개
            제거 — 모달이 너무 시끄럽고 산만했음. */}
        <div className={styles.iconContainer} aria-hidden="true">
          ✦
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
                  {t(
                    'credits.starter.meta',
                    '{credits} credits · the cheapest way to start'
                  ).replace('{credits}', String(starter.credits))}
                </span>
              </div>
              <button
                className={styles.starterButton}
                onClick={handleStarterCheckout}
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
          <button className={styles.purchaseButton} onClick={handlePurchase} autoFocus={!starter}>
            <span className={styles.buttonIcon} aria-hidden="true">
              ✦
            </span>
            {starter
              ? t('credits.seeAllPacks', 'See all packs')
              : t('credits.purchase', 'Buy credits')}
          </button>
          <button className={styles.laterButton} onClick={onClose}>
            {t('common.later', 'Later')}
          </button>
        </div>

        <button
          className={styles.closeButton}
          onClick={onClose}
          aria-label={t('common.close', 'Close')}
        >
          ✕
        </button>
      </div>
    </div>,
    document.body
  )
}
