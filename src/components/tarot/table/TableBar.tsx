'use client'

// 맨 위의 줄: 뒤로, 이름(홈으로), 지금 몇 번째 카드인지, 메뉴. 테이블에서는 사이트 메뉴가 보이지 않으므로
// 저장된 리딩 · 카드 목록 · 오늘의 카드로 가는 길이 여기 있다.

import Link from 'next/link'
import { useCallback, useState } from 'react'
import { say, type Pair } from '@/lib/tarot/table/types'
import type { TableStep } from '@/lib/tarot/table/machine'
import type { ScreenProps } from './props'
import { Sheet } from './Sheet'
import styles from './TableBar.module.css'

const BACK: Pair = { en: 'Back', ko: '뒤로' }
/** 보이는 이름이 그대로 들어 있어야 말로 누를 수 있다. */
const HOME: Pair = { en: 'DestinyPal Tarot, home', ko: 'DestinyPal Tarot, 홈으로' }
const AI_READER: Pair = { en: 'An AI reader', ko: 'AI 리더' }
const MENU: Pair = { en: 'Menu', ko: '메뉴' }
const CLOSE: Pair = { en: 'Close', ko: '닫기' }
const START_OVER: Pair = { en: 'Start over', ko: '처음부터 다시' }
const LINKS: ReadonlyArray<{ readonly href: string; readonly words: Pair }> = [
  { href: '/tarot/daily', words: { en: 'Today’s free card', ko: '오늘의 무료 카드' } },
  { href: '/tarot/history', words: { en: 'My saved readings', ko: '저장된 리딩' } },
  { href: '/tarot/cards', words: { en: 'All 78 cards', ko: '카드 78장 보기' } },
]
const cardOf = (at: number, count: number): Pair => ({
  en: `Card ${at} of ${count}`,
  ko: `${count}장 중 ${at}번째 카드`,
})

/** 카드가 정해진 뒤(deal · turn)와 첫 화면에는 돌아갈 곳이 없다. */
const NO_WAY_BACK: readonly TableStep[] = ['ask', 'deal', 'turn']

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export function TableBar({ state, send, lang }: ScreenProps) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const canGoBack = !NO_WAY_BACK.includes(state.step) && !(state.step === 'read' && state.at === 0)
  const turning = state.step === 'turn' || state.step === 'read'
  return (
    <>
      <header className={styles.bar}>
        {canGoBack && (
          <button
            type="button"
            className={styles.back}
            aria-label={say(BACK, lang)}
            onClick={() => send({ type: 'BACK' })}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
              <path d="M14.8 4.6c-3 2.3-5.3 4.6-7 7.2 1.9 2.8 4.3 5.2 7.2 7.4" />
            </svg>
          </button>
        )}
        <Link href="/" className={styles.brand} aria-label={say(HOME, lang)}>
          DestinyPal <i>Tarot</i>
        </Link>
        {turning ? (
          <span className={styles.progress}>
            {state.seats.map((seat, i) => (
              <i
                key={seat.id}
                data-done={i < state.turned || undefined}
                data-now={i === state.at || undefined}
              />
            ))}
            <span className={styles.heard}>{say(cardOf(state.at + 1, state.count), lang)}</span>
          </span>
        ) : (
          <span className={styles.tag}>{say(AI_READER, lang)}</span>
        )}
        <button
          type="button"
          className={styles.icon}
          aria-label={say(MENU, lang)}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...stroke}>
            <path d="M3.5 7.4c5-.6 11 .5 17-.2M3.4 12.3c6 .4 10-.5 17.2.1M3.6 17c5 .5 11-.4 16.8.2" />
          </svg>
        </button>
      </header>
      {open && (
        <Sheet label={say(MENU, lang)} onClose={close}>
          <nav className={styles.menu}>
            {LINKS.map(({ href, words }) => (
              <Link key={href} href={href} prefetch={false} className={styles.go}>
                {say(words, lang)}
              </Link>
            ))}
            {state.step !== 'ask' && (
              <button
                type="button"
                className={styles.go}
                onClick={() => {
                  close()
                  send({ type: 'START_OVER' })
                }}
              >
                {say(START_OVER, lang)}
              </button>
            )}
          </nav>
          <button type="button" className={styles.close} onClick={close}>
            {say(CLOSE, lang)}
          </button>
        </Sheet>
      )}
    </>
  )
}
