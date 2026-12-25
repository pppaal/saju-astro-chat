'use client'

// 몇 장으로 볼지. 장수마다 무엇이 더해지는지와 값을 같이 적는다.

import { costOf } from '@/lib/tarot/table/machine'
import { seatsFor } from '@/lib/tarot/table/seats'
import {
  say,
  TABLE_COUNTS,
  type Pair,
  type TableCount,
  type TableLang,
} from '@/lib/tarot/table/types'
import styles from './CountSheet.module.css'
import { Press } from './Press'
import { Sheet } from './Sheet'
import { creditsWord } from './words'

const HOW_MANY: Pair = { en: 'How many cards?', ko: '몇 장으로 볼까요?' }
const PLENTY: Pair = {
  en: 'Three is plenty for most questions.',
  ko: '대부분은 세 장이면 충분해요.',
}
const CHOSEN: Pair = { en: 'chosen', ko: '선택됨' }
const ONE_ANSWER: Pair = { en: 'One straight answer.', ko: '한 장으로 바로 듣는 답.' }

export const cardsWord = (n: number): Pair => ({
  en: `${n} ${n === 1 ? 'card' : 'cards'}`,
  ko: `${n}장`,
})

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** 그 장수면 어떤 자리들이 생기는지. 이름은 seatsFor 가 정한 것 그대로다. */
export function whatYouGet(question: string, count: TableCount): Pair {
  if (count === 1) return ONE_ANSWER
  const names = seatsFor(question, count).map((seat) => seat.name)
  if (count === 3) {
    const [a, b, c] = names.map((name) => lower(name.en))
    return { en: upper(`${a}, ${b}, and ${c}.`), ko: names.map((name) => name.ko).join(' · ') }
  }
  const [a, b] = names.slice(-2)
  const last = lower(b.en)
  const rest = last.startsWith('if ') ? `, and what happens ${last}` : ` and ${last}`
  return { en: `Adds ${lower(a.en)}${rest}.`, ko: `‘${a.ko}’, ‘${b.ko}’ 자리가 더해져요.` }
}

export interface CountSheetProps {
  readonly question: string
  readonly count: TableCount
  readonly lang: TableLang
  readonly onPick: (count: TableCount) => void
  readonly onClose: () => void
}

export function CountSheet({ question, count, lang, onPick, onClose }: CountSheetProps) {
  return (
    <Sheet label={say(HOW_MANY, lang)} onClose={onClose}>
      <h2 className={styles.title}>{say(HOW_MANY, lang)}</h2>
      {TABLE_COUNTS.map((n) => (
        <Press
          key={n}
          className={styles.option}
          aria-pressed={n === count}
          onClick={() => onPick(n)}
        >
          <span>
            <b>{say(cardsWord(n), lang)}</b>
            {n === count && <i> · {say(CHOSEN, lang)}</i>}
            <small>{say(whatYouGet(question, n), lang)}</small>
          </span>
          <em>{say(creditsWord(costOf(n)), lang)}</em>
        </Press>
      ))}
      <p className={styles.fine}>{say(PLENTY, lang)}</p>
    </Sheet>
  )
}
