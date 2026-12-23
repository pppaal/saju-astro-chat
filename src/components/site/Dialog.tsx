'use client'

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button, IconButton } from './Button'
import { CloseMark } from './icons'
import type { SiteLocale } from './links'
import { Overlay } from './Overlay'
import styles from './site.module.css'

export interface DialogProps {
  title: string
  /** What happened or what is asked. A screen reader reads it out together with the title. */
  text?: ReactNode
  /** Anything more: fields, boxes to tick, a list. Read out as a whole only when there is no `text`. */
  children?: ReactNode
  /** One or two <Button>s. The safe choice comes last and is 'second' or 'quiet'. */
  actions: ReactNode
  /** Escape, or a tap beside the sheet. Must mean "do nothing". */
  onClose: () => void
  /** Also puts a cross into the corner, with these words for a screen reader. */
  cross?: string
}

/** A small sheet that asks or tells one thing. Render it only while it is open. */
export function Dialog({ title, text, children, actions, onClose, cross }: DialogProps) {
  const id = useId()
  return (
    <Overlay
      place="middle"
      labelledBy={`${id}-title`}
      describedBy={text || children ? `${id}-text` : undefined}
      onClose={onClose}
    >
      {cross && (
        <div className={styles.dialogCross}>
          <IconButton label={cross} onClick={onClose}>
            <CloseMark />
          </IconButton>
        </div>
      )}
      <h2 id={`${id}-title`} className={styles.h3}>
        {title}
      </h2>
      {text && (
        <p id={`${id}-text`} className={styles.dialogText}>
          {text}
        </p>
      )}
      {children && (
        <div id={text ? undefined : `${id}-text`} className={styles.dialogText}>
          {children}
        </div>
      )}
      <div className={styles.actions}>{actions}</div>
    </Overlay>
  )
}

export interface Question {
  title: string
  text?: string
  /** The words on the button say what happens: "Delete", not "OK". */
  yes: string
  /** Default "Cancel". */
  no?: string
}

export interface Message {
  title: string
  text?: string
  /** Default "OK". */
  ok?: string
}

type Pending = { ask: Question | Message; settle: (yes: boolean) => void }

/**
 * Instead of window.confirm and window.alert:
 *
 *   const { ask, tell, dialog } = useDialog(locale)
 *   if (!(await ask({ title: 'Delete this reading?', yes: 'Delete' }))) return
 *   ...
 *   return <>{dialog}...</>
 */
export function useDialog(locale: SiteLocale): {
  ask: (question: Question) => Promise<boolean>
  tell: (message: Message) => Promise<void>
  /** Put this once in the component's output. */
  dialog: ReactNode
} {
  const ko = locale === 'ko'
  const [open, setOpen] = useState<Pending | null>(null)
  const pending = useRef<Pending | null>(null)

  const show = useCallback(
    (ask: Pending['ask']) =>
      new Promise<boolean>((resolve) => {
        pending.current?.settle(false)
        const next: Pending = {
          ask,
          settle: (yes) => {
            pending.current = null
            setOpen(null)
            resolve(yes)
          },
        }
        pending.current = next
        setOpen(next)
      }),
    []
  )

  // The page went away while the question was open: that is a "no".
  useEffect(() => () => pending.current?.settle(false), [])

  const tell = useCallback((message: Message) => show(message).then(() => undefined), [show])

  let dialog: ReactNode = null
  if (open) {
    const { ask, settle } = open
    const actions =
      'yes' in ask ? (
        <>
          <Button onClick={() => settle(true)}>{ask.yes}</Button>
          <Button kind="second" onClick={() => settle(false)}>
            {ask.no ?? (ko ? '취소' : 'Cancel')}
          </Button>
        </>
      ) : (
        <Button onClick={() => settle(true)}>{ask.ok ?? (ko ? '확인' : 'OK')}</Button>
      )
    dialog = (
      <Dialog title={ask.title} text={ask.text} actions={actions} onClose={() => settle(false)} />
    )
  }

  return { ask: show, tell, dialog }
}
