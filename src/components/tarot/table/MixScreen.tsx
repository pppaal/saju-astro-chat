'use client'

// 섞고, 떼고, 자리마다 한 장씩 놓는다. 여기 있는 것은 자리만 잡은 최소한의 화면이다.
// 카드는 서버가 뽑는다. 화면 글에서 "당신이 고른 카드"라고 말하지 않는다.

import { ackFor } from '@/lib/tarot/table/askBack'
import { costOf, DECK_PLACES } from '@/lib/tarot/table/machine'
import { say, TABLE_COUNTS, type Pair } from '@/lib/tarot/table/types'
import type { ScreenProps } from './props'
import styles from './TarotTable.module.css'
import { creditsWord } from './words'

const FOR_ME: Pair = { en: 'Choose for me', ko: '대신 놓아 주세요' }
const READY: Pair = { en: 'They’re all here', ko: '다 놓았어요' }
const countLabel = (n: number): Pair => ({
  en: `${n} ${n === 1 ? 'card' : 'cards'}, ${creditsWord(costOf(n)).en}`,
  ko: `${n}장, ${creditsWord(costOf(n)).ko}`,
})

/** 아직 비어 있는 뒷면 자리 아무 데나. 무슨 카드인지와는 상관없다. */
function anyPlaces(count: number, taken: readonly number[]): number[] {
  const free = Array.from({ length: DECK_PLACES }, (_, i) => i).filter((i) => !taken.includes(i))
  const places: number[] = []
  while (places.length < count && free.length > 0) {
    places.push(...free.splice(Math.floor(Math.random() * free.length), 1))
  }
  return places
}

export function MixScreen({ state, send, lang, signedIn }: ScreenProps) {
  const left = state.count - state.picks.length
  const next = state.seats[state.picks.length]
  const line = state.picks.length === 0 && state.step === 'mix' ? ackFor(state.told) : next?.pick
  return (
    <section className={styles.low}>
      <p aria-live="polite">{say(line ?? READY, lang)}</p>
      {left > 0 ? (
        <>
          <button
            type="button"
            className={styles.button}
            onClick={() => send({ type: 'CHOOSE_REST', places: anyPlaces(left, state.picks) })}
          >
            {say(FOR_ME, lang)}
          </button>
          <div>
            {TABLE_COUNTS.map((n) => (
              <button
                key={n}
                type="button"
                className={styles.quiet}
                aria-pressed={n === state.count}
                onClick={() => send({ type: 'COUNT', count: n })}
              >
                {say(countLabel(n), lang)}
              </button>
            ))}
          </div>
        </>
      ) : (
        <button
          type="button"
          className={styles.button}
          onClick={() => send({ type: 'PLACED', signedIn })}
        >
          {say(READY, lang)}
        </button>
      )}
    </section>
  )
}
