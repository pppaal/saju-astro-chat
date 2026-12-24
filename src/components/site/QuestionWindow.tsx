'use client'

import { Button } from './Button'
import { Dialog } from './Dialog'
import type { SiteLocale } from './links'
import type { Message, Question } from './useDialog'

interface QuestionWindowProps {
  ask: Question | Message
  locale: SiteLocale
  onYes: () => void
  onClose: () => void
}

/** What useDialog opens: a question with two buttons, or a message with one. */
export default function QuestionWindow({ ask, locale, onYes, onClose }: QuestionWindowProps) {
  const ko = locale === 'ko'
  return (
    <Dialog
      title={ask.title}
      text={ask.text}
      onClose={onClose}
      actions={
        'yes' in ask ? (
          <>
            <Button onClick={onYes}>{ask.yes}</Button>
            <Button kind="second" onClick={onClose}>
              {ask.no ?? (ko ? '취소' : 'Cancel')}
            </Button>
          </>
        ) : (
          <Button onClick={onYes}>{ask.ok ?? (ko ? '확인' : 'OK')}</Button>
        )
      }
    />
  )
}
