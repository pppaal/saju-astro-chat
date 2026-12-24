'use client'

import { useEffect, useRef } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { SmartLink } from '@/components/site/SmartLink'
import { CHAT_I18N } from '@/components/destiny-map/chat-i18n'
import type { HelpFirst } from '@/hooks/useHelpFirst'
import { crisisMessage } from '@/lib/safety/crisisMessage'
import styles from './chat.module.css'

/** A tap in the first moment was meant for the send button, not for the window that has just come up. */
const SECOND_TAP_MS = 1000
/** No closing by a tap beside the sheet: it is too easily done without having read anything. */
const stay = () => {}

export interface CrisisWindowProps {
  help: HelpFirst
  /** On a page without a conversation the help text stays here after the window is closed. */
  note?: boolean
}

/** Help for somebody in need. useHelpFirst decides when it opens; its words are in chat-i18n.ts. */
export function CrisisWindow({ help, note }: CrisisWindowProps) {
  const { lang, open, close } = help
  const lines = useRef<HTMLUListElement>(null)

  // Escape closes this window only, not the tarot window it may have opened on. A window that opens by
  // itself behind this one (birthday, first consent) does not get the focus. And the second of two
  // quick taps on "send" neither closes this window nor calls a number.
  useEffect(() => {
    if (!open) return
    const openedAt = performance.now()
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close()
    }
    const onClick = (event: MouseEvent) => {
      if (event.timeStamp - openedAt > SECOND_TAP_MS) return
      event.preventDefault()
      event.stopPropagation()
    }
    const onFocus = (event: FocusEvent) => {
      const sheet = lines.current?.closest<HTMLElement>('[role="dialog"]')
      if (sheet && !sheet.contains(event.target as Node)) sheet.focus()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('click', onClick, true)
    document.addEventListener('focusin', onFocus)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('click', onClick, true)
      document.removeEventListener('focusin', onFocus)
    }
  }, [open, close])

  if (!lang) return null
  if (!open) {
    return note ? (
      <p className={styles.helpNote} role="status" lang={lang}>
        {crisisMessage(lang)}
      </p>
    ) : null
  }

  const w = CHAT_I18N[lang]
  return (
    <Dialog
      title={w.crisisTitle}
      text={w.crisisMessage}
      lang={lang}
      onClose={stay}
      actions={<Button onClick={close}>{w.crisisClose}</Button>}
    >
      <p>{w.crisisHotline}:</p>
      <ul ref={lines} className={styles.hotlines}>
        {w.crisisLines.map((line) => (
          <li key={line.href}>
            <SmartLink href={line.href} className={styles.hotline}>
              {line.label}
            </SmartLink>
          </li>
        ))}
      </ul>
      <p>{w.groundingTip}</p>
    </Dialog>
  )
}
