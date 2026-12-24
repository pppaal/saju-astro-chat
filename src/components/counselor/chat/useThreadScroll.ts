'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { ThreadMessage } from './Thread'

/**
 * Where the reader is. A new question goes to the top and its answer grows below it; from then on the
 * page never moves by itself, however long the answer gets. A tarot result that comes in without a
 * question goes to the top the same way. An earlier chat opens with its last question at the top, so
 * what was asked and the answer in one line are the first things to read.
 *
 * Give the returned ref to the last turn. chat.module.css makes that turn as high as the thread, so
 * even a short question can stand at the top.
 */
export function useThreadScroll(
  messages: readonly ThreadMessage[],
  loading: boolean
): RefObject<HTMLElement | null> {
  const lastTurn = useRef<HTMLElement | null>(null)
  const seen = useRef<Seen>({ questions: 0, answers: 0, loading: false })

  useLayoutEffect(() => {
    const questions = messages.filter((m) => m.role === 'user').length
    const answers = messages.filter((m) => m.role === 'assistant').length
    const first = messages.find((m) => m.role !== 'system')?.content
    const before = seen.current
    seen.current = { questions, answers, loading, first }

    const turn = lastTurn.current
    if (!turn) return
    const another = before.first === undefined ? answers > 0 : before.first !== first
    if (another && !loading && !before.loading) {
      turn.scrollIntoView?.({ block: 'start' })
    } else if (
      questions === before.questions + 1 &&
      // The help lines come together with the message they answer.
      (loading || before.loading || answers === before.answers || messages.at(-1)?.help)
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

interface Seen {
  questions: number
  answers: number
  loading: boolean
  /** What the conversation begins with. Something else means that another chat was opened. */
  first?: string
}

function bringUp(element: HTMLElement) {
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  element.scrollIntoView?.({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
}
