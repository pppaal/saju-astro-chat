'use client'

import { useSession } from 'next-auth/react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { useOptionalLoginModal } from '@/contexts/LoginModalContext'
import { buildSignInUrl } from '@/lib/auth/signInUrl'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { REFEREE_CREDITS, REFERRER_CREDITS } from '@/lib/referral/rewards'
import { useSendLink } from './useSendLink'

const WORDS = {
  en: {
    title: 'Invite a friend',
    rule: `When a friend signs up through your link and buys credits for the first time, you get ${REFERRER_CREDITS} credits and they get ${REFEREE_CREDITS}.`,
    signIn: 'Sign in to get your link',
    invite: 'Get your invite link',
    making: 'Getting your link',
    copied: 'Your invite link is copied',
    failed: 'We couldn’t get your invite link. Please try again.',
    share: {
      title: 'DestinyPal invite',
      text: 'Get a free reading from your birthday on DestinyPal.',
    },
  },
  ko: {
    title: '친구 초대하기',
    rule: `친구가 내 링크로 가입해 처음 크레딧을 사면 나는 ${REFERRER_CREDITS}, 친구는 ${REFEREE_CREDITS} 크레딧을 받아요.`,
    signIn: '로그인하고 내 링크 받기',
    invite: '초대 링크 받기',
    making: '링크를 만드는 중이에요',
    copied: '초대 링크를 복사했어요',
    failed: '초대 링크를 만들지 못했어요. 다시 시도해 주세요.',
    share: { title: 'DestinyPal 초대', text: 'DestinyPal에서 사주·궁합 무료로 봐봐!' },
  },
} as const

/** One's own invite link, at the end of a free result. Guests sign in first and come back here. */
export function InviteFriend({ locale }: { locale: SiteLocale }) {
  const w = WORDS[locale]
  const { status } = useSession()
  const signIn = useOptionalLoginModal()
  const { busy, send, dialog } = useSendLink(locale)

  const guest = () => {
    const here = `${window.location.pathname}${window.location.search}`
    if (signIn) signIn.showLogin(here)
    else window.location.href = buildSignInUrl(here)
  }

  const invite = () => {
    trackFunnel('referral.invite_clicked')
    void send({
      path: '/api/referral/create-code',
      field: 'referralUrl',
      ...w.share,
      copied: w.copied,
      failed: w.failed,
    })
  }

  return (
    <Section title={w.title} lead={w.rule}>
      <Button
        kind="second"
        busy={busy}
        busyLabel={w.making}
        disabled={status === 'loading'}
        onClick={status === 'authenticated' ? invite : guest}
      >
        {status === 'unauthenticated' ? w.signIn : w.invite}
      </Button>
      {dialog}
    </Section>
  )
}
