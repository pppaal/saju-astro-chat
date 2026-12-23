'use client'

/**
 * ReferralInviteButton — 무료 결과 화면에서 로그인 유저가 자기 추천 링크
 * (/?ref=CODE)를 바로 공유하게 한다. 공유 버튼(결과 자랑)과 달리 이건 "친구
 * 데려오면 둘 다 크레딧" 동기를 노출하는 자리다.
 *
 * 추천 코드는 로그인 유저만 있으므로, 게스트(무료 결과의 대부분)에게는 "로그인하면
 * 초대 링크를 받아요" 버튼 + 같은 보상 규칙을 보여 준다(로그인 이유 하나 더). 보상은
 * 친구가 내 링크로 새로 가입하고(/api/referral/link: 신규 가입자만) 첫 결제를 할 때
 * 지급(referralService.grantReferralRewardOnFirstPurchase)이라 카피도 그대로 적는다.
 * 액수는 rewards.ts(SSOT). 추천 로직 자체는 건드리지 않는다.
 *
 * 게스트 로그인 안내는 결과가 URL 에 있는 화면에서만 켠다(guestSignIn). Google 로그인은
 * 전체 페이지 이동이라, 결과를 React state 에만 들고 있는 화면(/compatibility/free)은
 * 돌아오면 빈 폼이 되고, 게스트 id 로 뽑은 오늘의 카드(/tarot/daily)는 로그인 후 사용자
 * id 로 다시 뽑혀 '오늘의 카드'가 바뀐다 — 그런 화면에선 예전처럼 게스트에게 아무것도 안 그린다.
 */

import { useCallback, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Gift, Check, Loader2 } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { logger } from '@/lib/logger'
import { REFERRER_CREDITS, REFEREE_CREDITS } from '@/lib/referral/rewards'
import { useOptionalLoginModal } from '@/contexts/LoginModalContext'
import { buildSignInUrl } from '@/lib/auth/signInUrl'
import { ReadyLink, type MadeLink } from '@/components/share/ReadyLink'

const BUTTON_STYLE = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  padding: '11px 22px',
  borderRadius: 999,
  background: 'rgba(212,181,114,0.12)',
  color: '#d4b572',
  border: '1px solid rgba(212,181,114,0.4)',
  fontSize: 14,
  fontWeight: 700,
} as const

const RULE_STYLE = {
  fontSize: 11.5,
  lineHeight: 1.5,
  color: '#9aa3b8',
  textAlign: 'center',
} as const

export function ReferralInviteButton({
  isKo,
  guestSignIn = true,
}: {
  isKo: boolean
  /** 게스트에게 '로그인하고 내 초대 링크 받기'를 보일지 — 로그인 왕복 뒤 결과가 그대로인 화면만. */
  guestSignIn?: boolean
}) {
  const { status } = useSession()
  const loginModal = useOptionalLoginModal()
  const [phase, setPhase] = useState<'idle' | 'creating' | 'copied'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState<MadeLink | null>(null)
  const busyRef = useRef(false)

  const handleInvite = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    trackFunnel('referral.invite_clicked')
    setError(null)
    setReady(null)
    setPhase('creating')
    try {
      const res = await apiFetch('/api/referral/create-code', { method: 'POST' })
      const json = (await res.json().catch(() => null)) as {
        data?: { referralUrl?: string }
      } | null
      const url = json?.data?.referralUrl
      if (!res.ok || !url) {
        setError(isKo ? '초대 링크를 만들지 못했어요.' : 'Could not create an invite link.')
        return
      }
      const title = isKo ? 'DestinyPal 초대' : 'DestinyPal invite'
      const text = isKo
        ? 'DestinyPal에서 사주·궁합 무료로 봐봐!'
        : 'Check your free Saju & compatibility on DestinyPal!'
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, text, url })
          return
        } catch (err) {
          if ((err as Error & { name?: string })?.name === 'AbortError') return
        }
      }
      try {
        await navigator.clipboard.writeText(url)
        setPhase('copied')
        setTimeout(() => setPhase('idle'), 2000)
        return
      } catch {
        setReady({ url, title, text })
      }
    } catch (err) {
      logger.error('[ReferralInvite] create failed', err instanceof Error ? err : undefined)
      setError(isKo ? '네트워크 오류가 발생했어요.' : 'A network error occurred.')
    } finally {
      busyRef.current = false
      setPhase((p) => (p === 'creating' ? 'idle' : p))
    }
  }, [isKo])

  // 세션 확인 중엔 아무것도 그리지 않는다(게스트 안내가 깜빡였다 사라지는 것 방지).
  if (status === 'loading') return null

  // 게스트 — 추천 코드가 없으니 로그인 버튼 + 실제 보상 규칙. 로그인 후엔 지금 보던
  // 결과 페이지(쿼리 포함)로 돌아와 초대 버튼을 바로 쓴다.
  if (status !== 'authenticated') {
    if (!guestSignIn) return null
    const handleSignIn = () => {
      const here =
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : undefined
      if (loginModal) loginModal.showLogin(here)
      else if (typeof window !== 'undefined') window.location.href = buildSignInUrl(here)
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        <button type="button" onClick={handleSignIn} style={{ ...BUTTON_STYLE, cursor: 'pointer' }}>
          <Gift className="w-4 h-4" />
          {isKo ? '로그인하고 내 초대 링크 받기' : 'Sign in to get your invite link'}
        </button>
        <p style={RULE_STYLE}>
          {isKo
            ? `친구가 내 링크로 가입해 첫 결제를 하면 나 +${REFERRER_CREDITS} · 친구 +${REFEREE_CREDITS} 크레딧.`
            : `When a friend signs up with your link and makes their first purchase: you +${REFERRER_CREDITS}, they +${REFEREE_CREDITS} credits.`}
        </p>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <button
        type="button"
        onClick={() => void handleInvite()}
        disabled={phase === 'creating'}
        style={{ ...BUTTON_STYLE, cursor: phase === 'creating' ? 'wait' : 'pointer' }}
      >
        {phase === 'creating' ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : phase === 'copied' ? (
          <Check className="w-4 h-4" />
        ) : (
          <Gift className="w-4 h-4" />
        )}
        {phase === 'copied'
          ? isKo
            ? '초대 링크 복사됨!'
            : 'Invite link copied!'
          : isKo
            ? `친구 초대하고 ${REFERRER_CREDITS} 크레딧 받기`
            : `Invite a friend, earn ${REFERRER_CREDITS} credits`}
      </button>
      <p style={RULE_STYLE}>
        {isKo
          ? `친구가 첫 결제하면 나 +${REFERRER_CREDITS} · 친구 +${REFEREE_CREDITS} 크레딧.`
          : `When your friend makes their first purchase: you +${REFERRER_CREDITS}, they +${REFEREE_CREDITS} credits.`}
      </p>
      {error ? <span style={{ fontSize: 12, color: '#fda4af' }}>{error}</span> : null}
      {ready ? <ReadyLink link={ready} isKo={isKo} color={BUTTON_STYLE.color} /> : null}
    </div>
  )
}

export default ReferralInviteButton
