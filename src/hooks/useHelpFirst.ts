'use client'

// Help lines first. Every box where a visitor can write asks here before it does anything else, so
// that a message about hurting oneself meets the help lines and never a birthday, sign-in or credit
// window or a card table. The text stays in this file's memory only: it is not logged or stored.

import { useCallback, useEffect, useRef, useState } from 'react'
import { detectCrisis } from '@/components/destiny-map/chat-i18n'
import { chatReplyLang } from '@/i18n/localeSwitch'

/** How long a message waits for the word list before the short list decides. */
const LIST_WAIT_MS = 1500
const WAIT_STEP_MS = 100

let isSelfHarm: ((text: string) => boolean) | null = null
let loading: Promise<void> | null = null

/**
 * Fetches the word list of the server. It is big, so it is never part of a page's first load: boxes
 * call this when the visitor starts to type. Never rejects; a failed download is tried again.
 */
export function preloadHelpCheck(): Promise<void> {
  loading ??= import('@/lib/safety/crisis').then(
    (list) => {
      isSelfHarm = list.isSelfHarm
      // The first check is slow, because the browser has to build the patterns of the list. An empty
      // one does that while the visitor still types, so that sending is as quick as ever.
      setTimeout(() => list.isSelfHarm(''))
    },
    () => {
      loading = null
    }
  )
  return loading
}

/** The same decision as on the server. Late or failed list: the short list of chat-i18n decides. */
export async function needsHelp(text: string): Promise<boolean> {
  if (!isSelfHarm) {
    // Counted in short steps: a slow phone that stands still for a second or two takes the list in
    // right after that, and one long timer would be over just before.
    const list = preloadHelpCheck().then(() => true)
    const step = () => new Promise<false>((r) => setTimeout(() => r(false), WAIT_STEP_MS))
    for (let t = 0; t < LIST_WAIT_MS; t += WAIT_STEP_MS)
      if (await Promise.race([list, step()])) break
  }
  return isSelfHarm ? isSelfHarm(text) : detectCrisis(text, 'ko') || detectCrisis(text, 'en')
}

export interface HelpFirst {
  /** Language of the message that needed help, not of the screen. null: no help is shown. */
  lang: 'ko' | 'en' | null
  /** The window is open. Closed again, `lang` stays, so that a page can keep the help text. */
  open: boolean
  /**
   * Opens the window if the message needs it and returns its language. null: go on as usual.
   * 'stop': do not go on, because the visitor sent twice or has left the page meanwhile.
   */
  ask: (text: string, earlierUserTexts?: readonly string[]) => Promise<'ko' | 'en' | 'stop' | null>
  close: () => void
  /** Changes when the window closes: the text box takes the keyboard focus back. */
  focusToken: number | undefined
}

export function useHelpFirst(siteLang: 'ko' | 'en'): HelpFirst {
  const [shown, setShown] = useState<Pick<HelpFirst, 'lang' | 'open'>>({ lang: null, open: false })
  const [focusToken, setFocusToken] = useState<number>()
  const asking = useRef(false)
  // One send at a time. The next one may start only when the page has been drawn with the outcome of
  // this one: until then its box still holds the text, and a second tap would send, and charge, twice.
  useEffect(() => {
    asking.current = false
  }, [shown])
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const ask = useCallback<HelpFirst['ask']>(
    async (text, earlierUserTexts = []) => {
      if (asking.current) return 'stop'
      asking.current = true
      const found = await needsHelp(text)
      if (!mounted.current) {
        asking.current = false
        return 'stop'
      }
      const lang = found ? chatReplyLang(text, siteLang, earlierUserTexts).lang : null
      setShown({ lang, open: !!lang })
      return lang
    },
    [siteLang]
  )

  const close = useCallback(() => {
    setShown((s) => ({ ...s, open: false }))
    setFocusToken((n = 0) => n + 1)
  }, [])

  return { ...shown, ask, close, focusToken }
}
