'use client'

/**
 * '무료 질문 1개 남음 · 첫 구매: N크레딧 $X' — 상담 답이 끝난 직후, 남은 크레딧이 정확히 1
 * 이고 첫구매 스타터 자격(결제 이력 없음 + 스타터 판매 중)이 있을 때만 입력창 위에 조용히
 * 한 줄. 카운트다운·타이머 없음. 누르면 기존 크레딧 모달('부족' 모드 — 스타터 제안 포함)을
 * 연다. 결제·모달의 구매 로직은 건드리지 않는다.
 *
 * 판정·문구는 lib/funnel/lastFreeQuestion.ts, 숫자(크레딧·가격)는 서버가 pricing.ts 에서
 * 읽어 주는 /api/me/starter-eligibility 응답만 쓴다.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useOptionalCreditModal } from '@/contexts/CreditModalContext'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
import {
  lastFreeQuestionCopy,
  readRemainingCredits,
  readStarterOffer,
  shouldShowLastFreeQuestion,
  type StarterOfferInfo,
} from '@/lib/funnel/lastFreeQuestion'

interface LastFreeQuestionNoticeProps {
  lang: 'ko' | 'en'
  /** 답을 만드는 중(전송·스트리밍) — 이 동안엔 숨기고 판정하지 않는다. */
  busy: boolean
  /** 지금까지 받은 상담 답 개수 — 늘어날 때(새 답이 끝났을 때)만 다시 확인한다. */
  answerCount: number
  /** 이 상담의 질문 1턴 크레딧(creditCosts). 1 이 아니면 안내하지 않는다. */
  questionCost: number
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' })
  return res.ok ? res.json() : null
}

export default function LastFreeQuestionNotice({
  lang,
  busy,
  answerCount,
  questionCost,
}: LastFreeQuestionNoticeProps) {
  const { status } = useSession()
  const creditModal = useOptionalCreditModal()
  const [offer, setOffer] = useState<StarterOfferInfo | null>(null)
  const checkedCountRef = useRef(0)
  // 한 번 '자격 없음'(이미 구매함·스타터 미판매)이면 이 화면에선 더 묻지 않는다.
  const ineligibleRef = useRef(false)
  const shownTrackedRef = useRef(false)

  useEffect(() => {
    if (busy) {
      setOffer(null)
      return
    }
    if (status !== 'authenticated' || ineligibleRef.current) return
    if (answerCount <= checkedCountRef.current) return
    checkedCountRef.current = answerCount
    let cancelled = false
    void (async () => {
      try {
        const remaining = readRemainingCredits(await getJson('/api/me/credits'))
        if (remaining !== 1) {
          if (!cancelled) setOffer(null)
          return
        }
        const starter = readStarterOffer(await getJson('/api/me/starter-eligibility'))
        if (!starter) ineligibleRef.current = true
        if (cancelled) return
        if (shouldShowLastFreeQuestion(remaining, starter, questionCost)) {
          setOffer(starter)
          if (!shownTrackedRef.current) {
            shownTrackedRef.current = true
            // 안내 자체는 별도 유형 — 눌러서 열린 모달이 starter_offer_* 를 다시 세므로,
            // 같은 유형을 쓰면 한 여정이 노출·클릭 2번으로 잡힌다.
            trackFunnelEvent('last_free_notice_shown', { source: 'low_notice', pack: 'starter' })
          }
        } else {
          setOffer(null)
        }
      } catch {
        /* 조회 실패 — 안내 없이 진행 */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [busy, status, answerCount, questionCost])

  const onClick = useCallback(() => {
    trackFunnelEvent('last_free_notice_clicked', { source: 'low_notice', pack: 'starter' })
    creditModal?.showLowCredits(1)
  }, [creditModal])

  if (!offer || busy || !creditModal) return null
  const copy = lastFreeQuestionCopy(offer, lang)

  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="last-free-question-notice"
      style={{
        flex: '1 1 100%',
        textAlign: 'left',
        padding: '6px 10px',
        borderRadius: 10,
        border: '1px solid rgba(169, 131, 59, 0.28)',
        background: 'rgba(169, 131, 59, 0.07)',
        color: '#6b5a33',
        fontSize: 12.5,
        lineHeight: 1.45,
        cursor: 'pointer',
      }}
    >
      <span style={{ fontWeight: 600 }}>{copy.lead}</span>
      <span aria-hidden="true"> · </span>
      <span>{copy.offer}</span>
    </button>
  )
}
