'use client'

// 답 한 장: 카드들이 기우는 쪽 → 해 볼 일 하나 → 되묻는 질문. 여기 있는 것은 자리만 잡은 최소한의 화면이다.

import { useState } from 'react'
import { paragraphsOf, piecesWithCardNames } from '@/lib/tarot/table/looks'
import { closingFor, costOf } from '@/lib/tarot/table/machine'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { LIMITS, say, type Pair } from '@/lib/tarot/table/types'
import type { ScreenProps } from './props'
import styles from './TarotTable.module.css'
import { creditsWord, failedLine, tryAgainLabel } from './words'

const LOOKING: Pair = { en: 'Let me put them together.', ko: '카드들을 이어 볼게요.' }
const ONE_THING: Pair = { en: 'One thing to do', ko: '해 볼 일 하나' }
const YOUR_ANSWER: Pair = { en: 'Your answer', ko: '내 답' }
const KEEP: Pair = { en: 'Keep this', ko: '간직하기' }
const sendFor = (n: number): Pair => ({
  en: `Answer (${creditsWord(n).en})`,
  ko: `답하기 (${creditsWord(n).ko})`,
})

export function AnswerScreen({ state, send, lang, tryAgain }: ScreenProps) {
  const [said, setSaid] = useState('')
  const { answer, status, refund } = state.reading
  if (status === 'failed') {
    return (
      <section className={styles.low} role="alert">
        <p>{say(failedLine(refund, costOf(state.count)), lang)}</p>
        <button type="button" className={styles.button} onClick={tryAgain}>
          {say(tryAgainLabel(refund, costOf(state.count)), lang)}
        </button>
      </section>
    )
  }
  if (!answer || !state.drawn) {
    return (
      <p className={styles.low} aria-live="polite">
        {say(LOOKING, lang)}
      </p>
    )
  }
  const cards = state.drawn.map((d) => d.card)
  const busy = state.replies.some((r) => r.status === 'sending')
  return (
    <section className={styles.low} lang={state.readerLang}>
      {answer.headline && <h1 className={styles.title}>{answer.headline}</h1>}
      {paragraphsOf(answer.overall).map((paragraph, i) => (
        <p key={i}>
          {piecesWithCardNames(paragraph, cards).map((piece, k) =>
            piece.card === undefined ? (
              <span key={k}>{piece.text}</span>
            ) : (
              <button
                key={k}
                type="button"
                className={styles.word}
                onClick={() => send({ type: 'LOOK_AT', card: piece.card ?? 0 })}
              >
                {piece.text}
              </button>
            )
          )}
        </p>
      ))}
      <p>{closingFor(state)}</p>
      {answer.advice && (
        <div>
          <h2 lang={lang}>{say(ONE_THING, lang)}</h2>
          <p>{answer.advice}</p>
        </div>
      )}
      {answer.ask && <p>{answer.ask}</p>}
      {state.replies.map((r, i) => (
        <div key={i}>
          <p>{r.said}</p>
          {r.answer && <p>{r.answer}</p>}
          {r.status === 'failed' && (
            <p role="alert">{say(failedLine(r.refund, CREDIT_COSTS.tarotFollowup), lang)}</p>
          )}
        </div>
      ))}
      <form
        lang={lang}
        onSubmit={(e) => {
          e.preventDefault()
          send({ type: 'REPLY', text: said })
        }}
      >
        {answer.replies.map((reply) => (
          <button key={reply} type="button" className={styles.quiet} onClick={() => setSaid(reply)}>
            {reply}
          </button>
        ))}
        <input
          aria-label={say(YOUR_ANSWER, lang)}
          maxLength={LIMITS.reply}
          value={said}
          onChange={(e) => setSaid(e.target.value)}
          className={styles.field}
        />
        <button className={styles.button} disabled={busy || !said.trim()}>
          {say(sendFor(CREDIT_COSTS.tarotFollowup), lang)}
        </button>
      </form>
      <button
        type="button"
        className={styles.lineButton}
        lang={lang}
        onClick={() => send({ type: 'KEEP' })}
      >
        {say(KEEP, lang)}
      </button>
    </section>
  )
}
