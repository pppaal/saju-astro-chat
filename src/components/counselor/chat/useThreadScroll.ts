'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { ThreadMessage } from './Thread'

/**
 * Where the reader is. A new question goes to the top and its answer grows below it; from then on the
 * page never moves by itself, however long the answer gets. A tarot result that comes in without a
 * question goes to the top the same way. An opened old chat is moved by the page that opens it.
 *
 * Give the returned ref to the last turn. chat.module.css makes that turn as high as the thread, so
 * even a short question can stand at the top.
 */
export function useThreadScroll(
  messages: readonly ThreadMessage[],
  loading: boolean
): RefObject<HTMLElement | null> {
  const lastTurn = useRef<HTMLElement | null>(null)
  const seen = useRef({ questions: 0, answers: 0, loading: false })

  useLayoutEffect(() => {
    const questions = messages.filter((m) => m.role === 'user').length
    const answers = messages.filter((m) => m.role === 'assistant').length
    const before = seen.current
    seen.current = { questions, answers, loading }

    const turn = lastTurn.current
    if (!turn) return
    if (
      questions === before.questions + 1 &&
      (loading || before.loading || answers === before.answers)
    ) {
      bringUp(turn)
    } else if (
      !loading &&
      !before.loading &&
      questions === before.questions &&
      answers === before.answers + 1
    ) {
      const all = turn.querySelectorAll<HTMLElement>('[data-answer]')
      if (all.length) bringUp(all[all.length - 1])
    }
  }, [messages, loading])

  return lastTurn
}

function bringUp(element: HTMLElement) {
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  element.scrollIntoView?.({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
}
