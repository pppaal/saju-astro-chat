'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { lazyWindow, LoadPageAgain } from './lazyWindow'
import type { SiteLocale } from './links'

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

const QuestionWindow = lazyWindow(() => import('./QuestionWindow'), LoadPageAgain)

/**
 * Instead of window.confirm and window.alert. The window is fetched when it first opens, so a page
 * can use this without growing:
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

  const dialog = open && (
    <QuestionWindow
      ask={open.ask}
      locale={locale}
      onYes={() => open.settle(true)}
      onClose={() => open.settle(false)}
    />
  )
  return { ask: show, tell, dialog }
}
