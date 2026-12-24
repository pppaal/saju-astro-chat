'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import type { HelpFirst } from '@/hooks/useHelpFirst'
import { useModalDismiss } from '@/hooks/useModalA11y'
import { crisisMessage } from '@/lib/safety/crisisMessage'
import { CHAT_I18N } from '../chat-i18n'
import s from './CrisisModal.module.css'

/** A tap in the first moment was meant for the send button, not for the window that has just come up. */
const SECOND_TAP_MS = 1000

interface CrisisModalProps {
  help: HelpFirst
  /** On a page without a conversation the help text stays here after the window is closed. */
  note?: boolean
}

/**
 * Crisis support modal with hotline information
 * WCAG 2.1 AA compliant with proper ARIA attributes, focus trap, and keyboard navigation
 */
export default function CrisisModal({ help, note }: CrisisModalProps) {
  const { lang, open, close } = help
  // The window itself takes the focus, not its first number: a second Enter must not start a call.
  const focusTrapRef = useFocusTrap(open, { autoFocus: false })

  // Esc 닫기 + body 스크롤 잠금 (공용 훅).
  useModalDismiss(open, close)

  // Esc closes this window only, not the tarot window it may have opened on. A window that opens by
  // itself behind this one (birthday, first consent) does not get the focus. And the second of two
  // quick taps on "send" neither closes this window nor calls a number.
  useEffect(() => {
    if (!open) return
    const openedAt = performance.now()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    const onClick = (e: MouseEvent) => {
      if (e.timeStamp - openedAt > SECOND_TAP_MS) return
      e.preventDefault()
      e.stopPropagation()
    }
    const onFocus = (e: FocusEvent) => {
      const box = focusTrapRef.current
      if (box && !box.contains(e.target as Node)) box.focus()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('click', onClick, true)
    document.addEventListener('focusin', onFocus)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('click', onClick, true)
      document.removeEventListener('focusin', onFocus)
    }
  }, [open, close, focusTrapRef])

  if (!lang) {
    return null
  }

  if (!open) {
    return note ? (
      <p className={s.crisisNote} role="status" lang={lang}>
        {crisisMessage(lang)}
      </p>
    ) : null
  }

  const tr = CHAT_I18N[lang]
  return createPortal(
    // No closing by a tap beside the card: it is too easily done without having read anything.
    <div
      ref={focusTrapRef}
      tabIndex={-1}
      className={s.crisisModalOverlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="crisis-modal-title"
      aria-describedby="crisis-modal-description"
      lang={lang}
    >
      <div className={s.crisisModal}>
        <div className={s.crisisIcon} aria-hidden="true">
          💜
        </div>
        <h3 id="crisis-modal-title" className={s.crisisTitle}>
          {tr.crisisTitle}
        </h3>
        <p id="crisis-modal-description" className={s.crisisMessage}>
          {tr.crisisMessage}
        </p>
        <div className={s.crisisHotline}>
          <span className={s.crisisHotlineLabel}>{tr.crisisHotline}:</span>
          {tr.crisisLines.map((line) => (
            <a key={line.href} href={line.href} className={s.crisisHotlineNumber}>
              {line.label}
            </a>
          ))}
        </div>
        <p className={s.groundingTip}>{tr.groundingTip}</p>
        <button type="button" className={s.crisisCloseBtn} onClick={close}>
          {tr.crisisClose}
        </button>
      </div>
    </div>,
    document.body
  )
}
