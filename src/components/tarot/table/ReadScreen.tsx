'use client'

// 한 장씩 뒤집고 읽는다. 여기 있는 것은 자리만 잡은 최소한의 화면이다.

import { paragraphsOf, piecesWithLooks } from '@/lib/tarot/table/looks'
import { costOf, isWaiting, notQuiteFor } from '@/lib/tarot/table/machine'
import { say, type Pair } from '@/lib/tarot/table/types'
import type { ScreenProps } from './props'
import styles from './TarotTable.module.css'
import { creditsWord, failedLine, tryAgainLabel } from './words'

const TURN: Pair = { en: 'Turn it over', ko: '뒤집기' }
const turnFirst = (n: number): Pair => ({
  en: `Turn it over (uses ${creditsWord(n).en})`,
  ko: `뒤집기 (${creditsWord(n).ko})`,
})
const LOOKING: Pair = { en: 'Let me look at this one.', ko: '이 카드를 좀 볼게요.' }
const YES: Pair = { en: 'Sounds like me', ko: '제 얘기 같아요' }
const NO: Pair = { en: 'Not quite', ko: '조금 달라요' }
const NEXT: Pair = { en: 'Next card', ko: '다음 카드' }
const ANSWER: Pair = { en: 'So, my answer', ko: '그래서 답은' }

export function ReadScreen(props: ScreenProps) {
  const { state, send, lang, turnNext, tryAgain, pointAt } = props
  if (state.step === 'turn') {
    const seat = state.seats[state.turned]
    const label = state.turned === 0 ? turnFirst(costOf(state.count)) : TURN
    return (
      <section className={styles.low}>
        <h1 className={styles.title}>{say(seat.name, lang)}</h1>
        <button type="button" className={styles.button} onClick={turnNext}>
          {say(label, lang)}
        </button>
      </section>
    )
  }
  if (state.reading.status === 'failed') {
    return (
      <section className={styles.low} role="alert">
        <p>{say(failedLine(state.reading.refund, costOf(state.count)), lang)}</p>
        <button type="button" className={styles.button} onClick={tryAgain}>
          {say(tryAgainLabel(state.reading.refund, costOf(state.count)), lang)}
        </button>
      </section>
    )
  }
  const card = state.reading.cards[state.at]
  if (!card || isWaiting(state)) {
    return (
      <p className={styles.low} aria-live="polite">
        {say(LOOKING, lang)}
      </p>
    )
  }
  const asksCheck = state.at === 0 && state.count > 1 && state.turned === 1 && !state.check
  const last = state.at === state.count - 1
  return (
    <section className={styles.low} lang={state.readerLang}>
      {card.title && <h1 className={styles.title}>{card.title}</h1>}
      {paragraphsOf(card.interpretation).map((paragraph, i) => (
        <p key={i}>
          {piecesWithLooks(paragraph, card.looks).map((piece, k) =>
            piece.spot ? (
              <button
                key={k}
                type="button"
                className={styles.word}
                onClick={() => pointAt(piece.spot ?? null)}
              >
                {piece.text}
              </button>
            ) : (
              <span key={k}>{piece.text}</span>
            )
          )}
        </p>
      ))}
      {state.at === 0 && notQuiteFor(state) && <p>{notQuiteFor(state)}</p>}
      {asksCheck && (
        <div lang={lang}>
          <button
            type="button"
            className={styles.lineButton}
            onClick={() => send({ type: 'CHECK', said: 'yes' })}
          >
            {say(YES, lang)}
          </button>{' '}
          <button
            type="button"
            className={styles.lineButton}
            onClick={() => send({ type: 'CHECK', said: 'no' })}
          >
            {say(NO, lang)}
          </button>
        </div>
      )}
      <button
        type="button"
        className={styles.button}
        lang={lang}
        onClick={() => send({ type: 'NEXT' })}
      >
        {say(last ? ANSWER : NEXT, lang)}
      </button>
    </section>
  )
}
