'use client'

import { useSession } from 'next-auth/react'
import { useState } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { SignIn } from '@/components/site/SignIn'
import { useI18n } from '@/i18n/I18nProvider'
import { isInAppBrowser } from '@/lib/auth/detectInAppBrowser'
import { loginPromptCopy, type LoginPromptContext } from '@/lib/auth/loginPrompt'

export interface LoginRequiredModalProps {
  onClose: () => void
  /** Where to go after signing in. Default: this very address, with all that stands behind its "?". */
  callbackUrl?: string
  /** What somebody was about to do. Where the question is kept for them, the words say so. */
  context?: LoginPromptContext
}

/** Asks for signing in before something that needs an account. LoginModalContext opens and closes it. */
export default function LoginRequiredModal({
  onClose,
  callbackUrl,
  context = 'generic',
}: LoginRequiredModalProps) {
  const locale = useI18n().locale === 'ko' ? 'ko' : 'en'
  const { status } = useSession()
  // This page still took them for signed in, but the server did not: the session ended meanwhile.
  const [ended] = useState(status === 'authenticated')
  const words = loginPromptCopy(context, locale, { inApp: isInAppBrowser(), ended })

  return (
    <Dialog
      title={words.title}
      text={`${words.body} ${words.note}`}
      onClose={onClose}
      actions={
        <Button kind="quiet" onClick={onClose}>
          {locale === 'ko' ? '나중에' : 'Not now'}
        </Button>
      }
    >
      <SignIn
        locale={locale}
        callbackUrl={callbackUrl || `${window.location.pathname}${window.location.search}`}
      />
    </Dialog>
  )
}
