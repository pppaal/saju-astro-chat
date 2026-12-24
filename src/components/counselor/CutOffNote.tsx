'use client'

import React from 'react'
import { cutOffNote } from '@/lib/counselor/cutOffAnswer'
import styles from './CutOffNote.module.css'

interface CutOffNoteProps {
  lang: 'ko' | 'en'
  message: { content: string; noCreditUsed?: boolean }
  /** Only the last answer can be asked again. */
  onRetry?: () => void
  /** The button class of the chat it stands in. */
  buttonClassName?: string
}

/** Below an answer that did not reach its end: what happened, what it cost, another try. */
export default function CutOffNote({ lang, message, onRetry, buttonClassName }: CutOffNoteProps) {
  const { note, button } = cutOffNote(lang, message)
  return (
    <>
      <p className={styles.note}>{note}</p>
      {onRetry && (
        <button type="button" className={buttonClassName} onClick={onRetry}>
          <span aria-hidden="true">{'↻'}</span>
          {button}
        </button>
      )}
    </>
  )
}
