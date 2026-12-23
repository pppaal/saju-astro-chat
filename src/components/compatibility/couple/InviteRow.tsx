'use client'

import { useState } from 'react'
import { useSession } from 'next-auth/react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { fetchMyInvite } from './api'
import { copy, hasShareSheet, share } from './outbox'
import css from './report.module.css'
import { COUPLE_WORDS } from './words'

/**
 * The visitor's own link for new people, with credits for both. Last thing on the page, and only for
 * those who are signed in: a guest would have to sign in first and has something better to send here.
 */
export function InviteRow({ locale }: { locale: SiteLocale }) {
  const all = COUPLE_WORDS[locale]
  const w = all.credits
  const { status } = useSession()
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  if (status !== 'authenticated') return null

  const invite = async () => {
    trackFunnel('referral.invite_clicked')
    setBusy(true)
    const { data, trouble } = await fetchMyInvite()
    setBusy(false)
    if (!data) return setSaid(trouble === 'offline' ? w.offline : w.failed)
    const url = data.referralUrl
    if (hasShareSheet() && (await share({ ...w.message, url })) !== 'failed') return setSaid(null)
    setSaid((await copy(url)) === 'copied' ? w.copied : w.copyYourself(url))
  }

  return (
    <Section title={w.title} lead={w.rule}>
      <div className={css.asking}>
        <Button kind="second" busy={busy} busyLabel={all.send.making} onClick={() => void invite()}>
          {w.button}
        </Button>
        <p role="status">{said}</p>
      </div>
    </Section>
  )
}
