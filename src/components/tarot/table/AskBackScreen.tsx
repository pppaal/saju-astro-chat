'use client'

// 섞기 전에 되묻는 질문 하나, 그리고 두 가지를 한꺼번에 물었을 때 "어느 것부터?".
// 여기 있는 것은 자리만 잡은 최소한의 화면이다.

import { useState } from 'react'
import { OWN_LABEL, SKIP_LABEL } from '@/lib/tarot/table/askBack'
import { LIMITS, say, type Pair } from '@/lib/tarot/table/types'
import type { ScreenProps } from './props'
import styles from './TarotTable.module.css'

const WHICH: Pair = {
  en: 'There are two questions in there. Which one first?',
  ko: '질문이 두 개네요. 어느 것부터 볼까요?',
}
const DONE: Pair = { en: 'That’s it', ko: '이대로' }

export function AskBackScreen({ state, send, lang }: ScreenProps) {
  const [own, setOwn] = useState('')
  if (state.step === 'split' && state.split) {
    return (
      <section className={styles.stack}>
        <h1 className={styles.title}>{say(WHICH, lang)}</h1>
        {state.split.map((question, i) => (
          <button
            key={question}
            type="button"
            className={styles.lineButton}
            onClick={() => send({ type: 'FIRST_ONE', index: i === 0 ? 0 : 1, uiLang: lang })}
          >
            {question}
          </button>
        ))}
      </section>
    )
  }
  const back = state.askBack
  if (!back) return null
  const askId = back.id
  return (
    <section className={styles.stack}>
      <p className={styles.fine}>{state.question}</p>
      <h1 className={styles.title}>{say(back.question, lang)}</h1>
      {back.options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={styles.lineButton}
          onClick={() =>
            send({ type: 'TELL', answer: { kind: 'option', askId, optionId: option.id } })
          }
        >
          {say(option.label, lang)}
        </button>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send({ type: 'TELL', answer: { kind: 'own', askId, text: own } })
        }}
      >
        <input
          aria-label={say(OWN_LABEL, lang)}
          placeholder={say(OWN_LABEL, lang)}
          maxLength={LIMITS.ownAnswer}
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          className={styles.field}
        />
        <button className={styles.quiet} disabled={!own.trim()}>
          {say(DONE, lang)}
        </button>
      </form>
      <button
        type="button"
        className={styles.quiet}
        onClick={() => send({ type: 'TELL', answer: { kind: 'skip', askId } })}
      >
        {say(SKIP_LABEL, lang)}
      </button>
    </section>
  )
}
