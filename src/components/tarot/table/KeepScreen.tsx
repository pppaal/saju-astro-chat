'use client'

// 간직하는 한 장, 공유 그림, 달력 파일. 여기 있는 것은 자리만 잡은 최소한의 화면이다.
// 공유 그림에는 질문과 이름을 넣지 않는다(켜야만 들어간다).

import { say, type Pair } from '@/lib/tarot/table/types'
import type { ScreenProps } from './props'
import styles from './TarotTable.module.css'

const KEPT: Pair = { en: 'It’s in your readings.', ko: '내 리딩에 있어요.' }
const AGAIN: Pair = { en: 'Ask something else', ko: '다른 질문 하기' }

export function KeepScreen({ state, send, lang }: ScreenProps) {
  return (
    <section className={styles.stack}>
      <h1 className={styles.title} lang={state.readerLang}>
        {state.reading.answer?.hook || say(KEPT, lang)}
      </h1>
      <p className={styles.fine}>{say(KEPT, lang)}</p>
      <button type="button" className={styles.button} onClick={() => send({ type: 'START_OVER' })}>
        {say(AGAIN, lang)}
      </button>
    </section>
  )
}
