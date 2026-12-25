'use client'

import { FactList } from '@/components/personal/FactList'
import { Button } from '@/components/site/Button'
import { useDialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { useToast } from '@/components/site/Toast'
import { logger } from '@/lib/logger'
import { copyToClipboard } from '@/lib/utils/clipboard'
import styles from '../profile.module.css'
import type { Part } from '../useProfileData'
import { PROFILE_WORDS } from '../words'
import { Failed } from './Failed'
import type { ReferralResponse } from './profileShared'

interface InviteSectionProps {
  locale: SiteLocale
  referral: Part<ReferralResponse>
  onTryAgain: () => void
}

/** The invite link with its code, and what it brought so far. */
export function InviteSection({ locale, referral, onTryAgain }: InviteSectionProps) {
  const w = PROFILE_WORDS[locale].invite
  const toast = useToast()
  const { tell, dialog } = useDialog(locale)
  const url = referral?.referralUrl

  const copy = async () => {
    if (!url) return
    if (await copyToClipboard(url)) {
      toast.success(w.copied)
    } else {
      logger.warn('[profile/referral] clipboard failed')
      void tell({ title: w.copyYourself, text: url })
    }
  }

  const share = async () => {
    if (!url) return
    if ('share' in navigator) {
      try {
        // 공유 문구는 항상 영어로 통일(글로벌 일관성). URL 은 text 에 넣지 않고 url
        // 필드로만 보낸다 — text 에도 넣으면 카톡 등에서 링크가 두 번 찍힌다.
        await navigator.share({ title: 'DestinyPal', text: 'Join me on DestinyPal!', url })
        return
      } catch {
        // user cancelled or share not supported — fall through to copy
      }
    }
    void copy()
  }

  return (
    <Section title={w.title} lead={w.lead}>
      {referral === null ? (
        <Failed locale={locale} text={w.failed} onTryAgain={onTryAgain} />
      ) : (
        <>
          <FactList
            busy={!referral}
            items={[
              { label: w.code, value: <span translate="no">{referral?.referralCode}</span> },
              { label: w.joined, value: referral?.stats.total },
              { label: w.earned, value: referral?.stats.creditsEarned },
            ]}
          />
          <div className={styles.under}>
            <Button kind="second" disabled={!url} onClick={() => void share()}>
              {w.share}
            </Button>
            <Button kind="quiet" disabled={!url} onClick={() => void copy()}>
              {w.copy}
            </Button>
          </div>
        </>
      )}
      {dialog}
    </Section>
  )
}
