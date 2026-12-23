'use client'

// 첫 화면: 무슨 일이 마음에 걸리는지 묻는다. 여기 있는 것은 자리만 잡은 최소한의 화면이다.

import { useState } from 'react'
import { costOf } from '@/lib/tarot/table/machine'
import { LIMITS, say, type Pair } from '@/lib/tarot/table/types'
import type { ScreenProps } from './props'
import styles from './TarotTable.module.css'

const ASK: Pair = { en: 'What’s on your mind?', ko: '무슨 생각을 하고 있어요?' }
const HINT: Pair = {
  en: 'Say it the way you’d tell a friend.',
  ko: '친구에게 말하듯 적어 보세요.',
}
const LABEL: Pair = { en: 'Your question', ko: '질문' }
const START: Pair = { en: 'Start my reading', ko: '리딩 시작하기' }
const cost = (n: number): Pair => ({
  en: `Three cards, ${n} credit. You only use it when you turn the first one.`,
  ko: `카드 세 장, ${n}크레딧. 첫 카드를 뒤집을 때 쓰여요.`,
})

export function StartScreen({ send, lang }: ScreenProps) {
  const [question, setQuestion] = useState('')
  return (
    <form
      className={styles.stack}
      onSubmit={(e) => {
        e.preventDefault()
        send({ type: 'ASK', question, uiLang: lang })
      }}
    >
      <h1 className={styles.title}>{say(ASK, lang)}</h1>
      <textarea
        aria-label={say(LABEL, lang)}
        placeholder={say(HINT, lang)}
        maxLength={LIMITS.question}
        rows={2}
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        className={styles.field}
      />
      <button className={styles.button} disabled={question.trim().length < 3}>
        {say(START, lang)}
      </button>
      <p className={styles.fine}>{say(cost(costOf(3)), lang)}</p>
    </form>
  )
}
