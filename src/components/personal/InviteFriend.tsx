'use client'

import { useState } from 'react'
import { useSession } from 'next-auth/react'
import { Button } from '@/components/site/Button'
import { useDialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { useToast } from '@/components/site/Toast'
import { useOptionalLoginModal } from '@/contexts/LoginModalContext'
import { apiFetch } from '@/lib/api'
import { buildSignInUrl } from '@/lib/auth/signInUrl'
import { logger } from '@/lib/logger'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { REFEREE_CREDITS, REFERRER_CREDITS } from '@/lib/referral/rewards'
import { copyToClipboard } from '@/lib/utils/clipboard'

const WORDS = {
  en: {
    title: 'Invite a friend',
    rule: `When a friend signs up through your link and buys credits for the first time, you get ${REFERRER_CREDITS} credits and they get ${REFEREE_CREDITS}.`,
    signIn: 'Sign in to get your link',
    invite: 'Get your invite link',
    making: 'Getting your link',
    copied: 'Your invite link is copied',
    copyYourself: 'Copy your invite link',
    failed: 'We couldn’t get your invite link. Please try again.',
    network: 'We couldn’t reach our server. Check your connection and try again.',
    share: {
      title: 'DestinyPal invite',
      text: 'Check your free Saju & compatibility on DestinyPal!',
    },
  },
  ko: {
    title: '친구 초대하기',
    rule: `친구가 내 링크로 가입해 처음 크레딧을 사면 나는 ${REFERRER_CREDITS}, 친구는 ${REFEREE_CREDITS} 크레딧을 받아요.`,
    signIn: '로그인하고 내 링크 받기',
    invite: '초대 링크 받기',
    making: '링크를 만드는 중이에요',
    copied: '초대 링크를 복사했어요',
    copyYourself: '초대 링크를 직접 복사해 주세요',
    failed: '초대 링크를 만들지 못했어요. 다시 시도해 주세요.',
    network: '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
    share: { title: 'DestinyPal 초대', text: 'DestinyPal에서 사주·궁합 무료로 봐봐!' },
  },
} as const

const cancelled = (error: unknown) => (error as { name?: string } | null)?.name === 'AbortError'

/** One's own invite link, at the end of a free result. Guests sign in first and come back here. */
export function InviteFriend({ locale }: { locale: SiteLocale }) {
  const w = WORDS[locale]
  const { status } = useSession()
  const signIn = useOptionalLoginModal()
  const toast = useToast()
  const { tell, dialog } = useDialog(locale)
  const [busy, setBusy] = useState(false)

  const guest = () => {
    const here = `${window.location.pathname}${window.location.search}`
    if (signIn) signIn.showLogin(here)
    else window.location.href = buildSignInUrl(here)
  }

  const invite = async () => {
    trackFunnel('referral.invite_clicked')
    setBusy(true)
    try {
      const response = await apiFetch('/api/referral/create-code', { method: 'POST' })
      const answer = (await response.json().catch(() => null)) as {
        data?: { referralUrl?: string }
      } | null
      const url = answer?.data?.referralUrl
      if (!response.ok || !url) {
        toast.error(w.failed)
        return
      }
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ ...w.share, url })
          return
        } catch (error) {
          if (cancelled(error)) return
        }
      }
      if (await copyToClipboard(url)) toast.success(w.copied)
      else void tell({ title: w.copyYourself, text: url })
    } catch (error) {
      logger.error('[InviteFriend] no link', error instanceof Error ? error : undefined)
      toast.error(w.network)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title={w.title} lead={w.rule}>
      <Button
        kind="second"
        busy={busy}
        busyLabel={w.making}
        disabled={status === 'loading'}
        onClick={status === 'authenticated' ? () => void invite() : guest}
      >
        {status === 'unauthenticated' ? w.signIn : w.invite}
      </Button>
      {dialog}
    </Section>
  )
}
