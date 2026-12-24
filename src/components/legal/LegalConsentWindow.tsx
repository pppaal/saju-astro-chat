'use client'

import { signOut } from 'next-auth/react'
import { useState } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { TickField } from '@/components/site/Field'
import { TextLink } from '@/components/site/TextLink'
import { useI18n } from '@/i18n/I18nProvider'
import { clearClientCacheAndSignOut } from '@/lib/auth/clearClientCache'
import { logger } from '@/lib/logger'

export interface LegalConsentWindowProps {
  onAgreed: () => void
}

const NOTHING_TICKED = { terms: false, privacy: false, age: false }

/** Three boxes to tick, none of them ticked for anybody. The only other way out is to sign out. */
export default function LegalConsentWindow({ onAgreed }: LegalConsentWindowProps) {
  const ko = useI18n().locale === 'ko'
  const [ticked, setTicked] = useState(NOTHING_TICKED)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const box = (name: keyof typeof ticked) => ({
    checked: ticked[name],
    disabled: busy,
    onChange: (event: { target: { checked: boolean } }) => {
      const { checked } = event.target
      setTicked((now) => ({ ...now, [name]: checked }))
    },
  })

  const agree = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const res = await fetch('/api/me/legal-consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acceptedTerms: true, acceptedPrivacy: true, ageConfirmed: true }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      onAgreed()
    } catch (err) {
      logger.warn('[legal-consent] submit failed', err)
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Dialog
      title={ko ? '이용 전 동의가 필요해요' : 'Before you continue'}
      text={
        ko
          ? 'DestinyPal을 이용하시려면 아래 사항에 모두 동의해 주세요.'
          : 'To use DestinyPal with an account, please agree to all three.'
      }
      // Escape and a tap beside the window do nothing: this one needs an answer.
      onClose={() => undefined}
      actions={
        <>
          <Button
            disabled={!(ticked.terms && ticked.privacy && ticked.age)}
            busy={busy}
            busyLabel={ko ? '처리 중…' : 'Saving…'}
            onClick={() => void agree()}
          >
            {ko ? '동의하고 계속하기' : 'Agree and continue'}
          </Button>
          <Button
            kind="quiet"
            disabled={busy}
            onClick={() => void clearClientCacheAndSignOut(() => signOut({ callbackUrl: '/' }))}
          >
            {ko ? '동의하지 않고 로그아웃' : 'Sign out instead'}
          </Button>
        </>
      }
    >
      <TickField {...box('terms')}>
        {ko ? '(필수) ' : 'I agree to the '}
        <TextLink href="/policy/terms" newTab>
          {ko ? '이용약관' : 'Terms of Service'}
        </TextLink>
        {ko ? '에 동의합니다.' : '. (Required)'}
      </TickField>
      <TickField {...box('privacy')}>
        {ko ? '(필수) ' : 'I agree to the '}
        <TextLink href="/policy/privacy" newTab>
          {ko ? '개인정보처리방침' : 'Privacy Policy'}
        </TextLink>
        {ko ? '에 동의합니다.' : '. (Required)'}
      </TickField>
      <TickField {...box('age')}>
        {ko ? '(필수) 만 14세 이상입니다.' : 'I am 14 years of age or older. (Required)'}
      </TickField>
      {failed && (
        <p role="alert">
          {ko
            ? '동의 처리에 실패했어요. 잠시 후 다시 시도해 주세요.'
            : 'We couldn’t save your answer. Please try again in a moment.'}
        </p>
      )}
    </Dialog>
  )
}
