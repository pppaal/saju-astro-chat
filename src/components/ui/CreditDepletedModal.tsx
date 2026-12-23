'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useI18n } from '@/i18n/I18nProvider'
import { useModalDismiss, useModalTransition } from '@/hooks/useModalA11y'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { CREDIT_PACKS, type CreditPack } from '@/lib/config/pricing'
import {
  isEnough,
  missingCredits,
  packAnchor,
  packForMissingCredits,
} from '@/lib/credits/shortfall'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
import styles from './CreditDepletedModal.module.css'

interface CreditDepletedModalProps {
  isOpen: boolean
  onClose: () => void
  /** depleted: 서버가 거절했다(크레딧은 쓰지 않았다). low: 아직 쓸 수 있는 사람이 선택지를 열었다. */
  type?: 'depleted' | 'low'
  /** 거절된 동작에 드는 크레딧. 모르면 비운다 — 창도 말하지 않는다. */
  requiredCredits?: number
  /** 지금 잔액. 모르면 비운다 — 0 이라고 짐작하지 않는다. */
  remainingCredits?: number
}

interface StarterPack {
  credits: number
  krw: number
  usd: number
}

/** 첫 구매 팩을 살 수 있는지 묻는 동안 이만큼은 자리만 비워 둔다. 답이 더 늦으면 가격 페이지의 팩을 먼저
 *  보여 주고, 답이 오면 같은 자리에서 바꾼다. */
const OFFER_WAIT_MS = 1500

export default function CreditDepletedModal({
  isOpen,
  onClose,
  type = 'depleted',
  requiredCredits,
  remainingCredits,
}: CreditDepletedModalProps) {
  const router = useRouter()
  const { t, locale } = useI18n()
  const { isVisible, isAnimating } = useModalTransition(isOpen)
  const trapRef = useFocusTrap(isOpen)
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  const isDepleted = type === 'depleted' || remainingCredits === undefined
  // 모자란 수(모르면 null). 이만큼을 채우는 팩만 권한다 — 25개가 드는 리포트 앞에서 8개짜리 첫 구매
  // 팩을 권하면, 사고도 열 수 없다.
  const missing = missingCredits({ required: requiredCredits, remaining: remainingCredits })
  const starterFits = !isDepleted || isEnough(CREDIT_PACKS.starter, missing)

  // 첫구매 한정 스타터팩 자격 — 모달이 열릴 때 1회 조회(모자란 만큼을 채울 때만). 자격 있으면
  // 인라인 오퍼를 띄워 /pricing 으로 보내지 않고 바로 살 수 있게 한다. undefined = 아직 답이 없다.
  const [starter, setStarter] = useState<StarterPack | null | undefined>(undefined)
  const [starterBusy, setStarterBusy] = useState(false)
  // 계측용 — 제안이 보인 모달 종류(소진/부족). 자격 조회 effect 가 isOpen 에만 반응하게 ref 로.
  const typeRef = useRef(type)
  typeRef.current = type
  useEffect(() => {
    if (!isOpen || !starterFits) return
    let gone = false
    setStarter(undefined)
    fetch('/api/me/starter-eligibility', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((res): StarterPack | null => res?.data?.pack ?? res?.pack ?? null)
      .catch(() => null) // 자격 조회 실패는 조용히 — 가격 페이지의 팩을 권한다
      .then((pack) => {
        if (gone) return
        setStarter(pack)
        if (!pack) return
        trackFunnelEvent('starter_offer_shown', {
          source: typeRef.current === 'low' ? 'modal_low' : 'modal_depleted',
          pack: 'starter',
        })
      })
    const slow = setTimeout(() => setStarter((pack) => pack ?? null), OFFER_WAIT_MS)
    return () => {
      gone = true
      clearTimeout(slow)
    }
  }, [isOpen, starterFits])

  // 결제 후 돌아올 URL 저장 — 경로뿐 아니라 쿼리(질문·생년월일 등)까지
  // 보존해야 결제 후 "그 자리"(보던 상담 화면)로 정확히 복귀한다.
  const saveReturnUrl = useCallback(() => {
    if (typeof window === 'undefined') return
    const currentPath = window.location.pathname
    if (currentPath !== '/pricing' && currentPath !== '/success') {
      localStorage.setItem('checkout_return_url', currentPath + window.location.search)
    }
  }, [])

  // 가격 페이지로. 창이 권한 팩이 있으면 그 팩 자리로 — 다섯 장 가운데에서 다시 찾지 않게.
  const goToPricing = useCallback(
    (pack?: CreditPack | null) => {
      saveReturnUrl()
      onClose()
      router.push(pack ? `/pricing#${packAnchor(pack.id)}` : '/pricing')
    },
    [onClose, router, saveReturnUrl]
  )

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
      goToPricing()
    } catch {
      goToPricing()
    } finally {
      setStarterBusy(false)
    }
  }, [starterBusy, saveReturnUrl, goToPricing])

  const formatPrice = ({ usd, krw }: { usd: number; krw: number }) =>
    locale === 'en' ? `$${usd.toFixed(2)}` : `₩${krw.toLocaleString('ko-KR')}`

  // Esc 닫기 + body 스크롤 잠금 (공용 훅).
  useModalDismiss(isOpen, onClose)

  // 창이 열리면 포커스는 권하는 단추로 간다. 첫 구매 팩이 늦게 오면 방문자가 아직 '크레딧 구매'에 있을 때만
  // 그 단추로 따라가고, 이미 다른 단추로 옮겼으면 그대로 둔다. preventScroll: 긴 창은 제목부터 보인다.
  const buyButton = useRef<HTMLButtonElement>(null)
  const starterButton = useRef<HTMLButtonElement>(null)
  const hasStarterOffer = starterFits && !!starter
  useEffect(() => {
    if (!isOpen || !isVisible || !mounted) return
    const at = document.activeElement
    if (at !== buyButton.current && trapRef.current?.contains(at)) return
    const offered = starterButton.current ?? buyButton.current
    offered?.focus({ preventScroll: true })
  }, [isOpen, isVisible, mounted, hasStarterOffer, trapRef])

  if (!isVisible || !mounted) {
    return null
  }

  // 권할 것은 하나 — 살 수 있고 충분하면 첫 구매 팩, 아니면 모자란 만큼을 채우는 가장 작은 팩.
  const offeredStarter = starterFits && starter ? starter : null
  const awaitingOffer = isDepleted && starterFits && starter === undefined
  const offeredPack =
    isDepleted && !offeredStarter && !awaitingOffer ? packForMissingCredits(missing) : null

  // 문구는 en/ko 사전(credits.* · common.*)에 있다. 인라인 fallback 은 사전 로드 전에만 쓰이므로
  // 영어로 둔다 — 한국어 fallback 은 영어 사용자에게 그대로 새어 나갔다.
  // '부족' 모드는 아직 쓸 크레딧이 있는 사람(예: 무료 질문 1개 남음 안내)에게 열린다 —
  // 막힌 것처럼 말하지 않고 남은 수를 단·복수 맞춰 그대로, 경고 아이콘 없이.
  const getTitle = () => {
    if (!isDepleted) {
      return remainingCredits === 1
        ? t('credits.low.titleOne', 'You have 1 credit left')
        : t('credits.low.title', 'You have {count} credits left').replace(
            '{count}',
            String(remainingCredits)
          )
    }
    return remainingCredits === 0
      ? t('credits.depleted.titleNone', "You're out of credits")
      : t('credits.depleted.title', 'Not enough credits')
  }

  // 아는 수만 말한다 — 둘 다 알면 둘 다, 하나만 알면 그 하나, 모르면 수 없이.
  const getDescription = () => {
    if (!isDepleted) {
      return t(
        'credits.low.description',
        'You can keep going with what you have. If you want more for later, the options are below.'
      )
    }
    if (requiredCredits === undefined) {
      return t(
        'credits.depleted.description',
        'This needs more credits than you have, so it didn’t start. No credits were used.'
      )
    }
    const one = requiredCredits === 1
    if (remainingCredits === undefined) {
      return (
        one
          ? t(
              'credits.depleted.takesOne',
              'This takes 1 credit. That’s more than you have, so it didn’t start. No credits were used.'
            )
          : t(
              'credits.depleted.takes',
              'This takes {required} credits. That’s more than you have, so it didn’t start. No credits were used.'
            )
      ).replace('{required}', String(requiredCredits))
    }
    return (
      one
        ? t('credits.depleted.takesOneHas', 'This takes 1 credit. You have {remaining}.')
        : t('credits.depleted.takesHas', 'This takes {required} credits. You have {remaining}.')
    )
      .replace('{required}', String(requiredCredits))
      .replace('{remaining}', String(remainingCredits))
  }

  // 위 문장이 이미 잔액을 말하면 상자로 한 번 더 보여 주지 않는다. 모르면 상자도 없다.
  const showsBalance =
    remainingCredits !== undefined && (!isDepleted || requiredCredits === undefined)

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
      aria-describedby="credit-modal-text"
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

        <div className={styles.description}>
          <p id="credit-modal-text" className={styles.mainDesc}>
            {getDescription()}
          </p>
        </div>

        {showsBalance && (
          <div className={styles.creditDisplay}>
            <div className={styles.creditIcon} aria-hidden="true">
              ✦
            </div>
            <div className={styles.creditInfo}>
              <span className={styles.creditLabel}>{t('credits.remaining', 'Credits left')}</span>
              <span
                className={`${styles.creditValue} ${remainingCredits === 0 ? styles.empty : styles.low}`}
              >
                {remainingCredits}
                <span className={styles.creditUnit}>
                  {remainingCredits === 1
                    ? t('credits.unitOne', 'credit')
                    : t('credits.unit', 'credits')}
                </span>
              </span>
            </div>
          </div>
        )}

        {/* 답을 기다리는 동안 자리를 비워 두고, 나중에 첫 구매 팩으로 바뀔 수 있는 카드도 그 높이로
            둔다 — 아래 버튼이 손가락 밑에서 밀려나지 않게. */}
        {awaitingOffer && <div className={styles.offerPlace} aria-busy="true" />}

        {offeredPack && (
          <button
            type="button"
            className={`${styles.starterOffer} ${styles.packOffer} ${starterFits ? styles.offerPlace : ''}`}
            onClick={() => goToPricing(offeredPack)}
          >
            <span className={styles.starterBadge}>
              {t('credits.pack.enough', 'Enough for this')}
            </span>
            <span className={styles.starterBody}>
              <span className={styles.starterInfo}>
                <span className={styles.starterTitle}>
                  {t(`pricing.creditPackNames.${offeredPack.id}`)}
                </span>
                <span className={styles.starterMeta}>
                  {t('credits.pack.credits', '{credits} credits').replace(
                    '{credits}',
                    String(offeredPack.credits)
                  )}
                </span>
              </span>
              <span className={styles.packPrice}>{formatPrice(offeredPack.pricing)}</span>
            </span>
          </button>
        )}

        {offeredStarter && (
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
                  ).replace('{credits}', String(offeredStarter.credits))}
                </span>
              </div>
              <button
                ref={starterButton}
                className={styles.starterButton}
                onClick={handleStarterCheckout}
                disabled={starterBusy}
              >
                {starterBusy
                  ? t('common.loading', 'Loading…')
                  : `${formatPrice(offeredStarter)} ${t('credits.starter.cta', 'Start now')}`}
              </button>
            </div>
          </div>
        )}

        <div className={styles.buttons}>
          <button
            ref={buyButton}
            className={styles.purchaseButton}
            onClick={() => goToPricing(offeredPack)}
          >
            <span className={styles.buttonIcon} aria-hidden="true">
              ✦
            </span>
            {offeredStarter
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
