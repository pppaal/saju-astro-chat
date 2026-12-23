'use client'

// 카드보다 사람이 먼저. 위기 표현이 보이면 어느 단계에서든 이 화면으로 온다. 크레딧은 쓰이지 않는다.
// 안내 문구는 상담사와 같은 것(crisisMessage)을 쓴다. 여기 있는 것은 자리만 잡은 최소한의 화면이다.

import { crisisMessage } from '@/lib/safety/crisis'
import { say, type Pair } from '@/lib/tarot/table/types'
import type { ScreenProps } from './props'
import styles from './TarotTable.module.css'

const BACK: Pair = { en: 'Back to the table', ko: '테이블로 돌아가기' }

export function CareScreen({ send, lang }: ScreenProps) {
  return (
    <section className={styles.stack}>
      <p style={{ whiteSpace: 'pre-line' }}>{crisisMessage(lang)}</p>
      <button type="button" className={styles.quiet} onClick={() => send({ type: 'BACK' })}>
        {say(BACK, lang)}
      </button>
    </section>
  )
}
