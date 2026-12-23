'use client'

import { say, type Pair } from '@/lib/tarot/table/types'
import type { TableStep } from '@/lib/tarot/table/machine'
import type { ScreenProps } from './props'
import styles from './TarotTable.module.css'

const BACK: Pair = { en: 'Back', ko: '뒤로' }
const AI_READER: Pair = { en: 'An AI reader', ko: 'AI 리더' }

/** 카드가 정해진 뒤(deal · turn)와 첫 화면에는 돌아갈 곳이 없다. */
const NO_WAY_BACK: readonly TableStep[] = ['ask', 'deal', 'turn']

export function TableBar({ state, send, lang }: ScreenProps) {
  const canGoBack = !NO_WAY_BACK.includes(state.step) && !(state.step === 'read' && state.at === 0)
  return (
    <header className={styles.bar}>
      {canGoBack && (
        <button
          type="button"
          className={styles.back}
          aria-label={say(BACK, lang)}
          onClick={() => send({ type: 'BACK' })}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true">
            <path
              d="M14.8 4.6c-3 2.3-5.3 4.6-7 7.2 1.9 2.8 4.3 5.2 7.2 7.4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
      <span className={styles.brand}>DestinyPal Tarot</span>
      <span className={styles.tag}>{say(AI_READER, lang)}</span>
    </header>
  )
}
