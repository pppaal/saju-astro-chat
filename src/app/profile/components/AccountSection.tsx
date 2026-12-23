'use client'

import { useState } from 'react'
import { Button } from '@/components/site/Button'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { PROFILE_WORDS } from '../words'

const DeleteAccountWindow = lazyWindow(() => import('./DeleteAccountWindow'), LoadPageAgain)

interface AccountSectionProps {
  locale: SiteLocale
  /** 계정 삭제 확인 문구: 이메일이 있으면 이메일, 없으면 "DELETE". */
  email: string | null | undefined
  /** What would be lost with the account, if we know. */
  credits: number | undefined
}

/** Deleting the account: easy to find, and nothing happens until the e-mail address is typed in. */
export function AccountSection({ locale, email, credits }: AccountSectionProps) {
  const w = PROFILE_WORDS[locale].account
  const [open, setOpen] = useState(false)
  return (
    <Section title={w.title} lead={w.lead}>
      <Button kind="second" onClick={() => setOpen(true)}>
        {w.delete}
      </Button>
      {open && (
        <DeleteAccountWindow
          locale={locale}
          expected={email || 'DELETE'}
          credits={credits}
          onClose={() => setOpen(false)}
        />
      )}
    </Section>
  )
}
