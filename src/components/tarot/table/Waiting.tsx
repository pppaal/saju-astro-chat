'use client'

// 리더가 카드를 보는 동안. 몇 초면 끝나지만, 길어지면 길어진다고 말한다 — 크레딧에 대한 약속은 하지 않는다.

import { useEffect, useState } from 'react'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import styles from './Waiting.module.css'

const LOOKING: Pair = { en: 'Let me look at this one.', ko: '이 카드를 좀 볼게요.' }
const STILL: Pair = {
  en: 'Still looking. I’d rather take my time than guess.',
  ko: '아직 보고 있어요. 짐작하느니 천천히 볼게요.',
}
const LONG: Pair = {
  en: 'This one’s taking a while. Your cards aren’t going anywhere.',
  ko: '이번엔 좀 오래 걸리네요. 카드는 어디 안 가요.',
}
const STILL_MS = 5000
const LONG_MS = 20000

export interface WaitingProps {
  readonly lang: TableLang
  readonly title?: Pair
  /** 다른 글 사이에 놓일 때. */
  readonly small?: boolean
}

export function Waiting({ lang, title = LOOKING, small = false }: WaitingProps) {
  const [line, setLine] = useState<Pair | null>(null)
  useEffect(() => {
    const timers = [
      window.setTimeout(() => setLine(STILL), STILL_MS),
      window.setTimeout(() => setLine(LONG), LONG_MS),
    ]
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [])
  return (
    <div className={styles.waiting} role="status" lang={lang}>
      <p className={small ? undefined : styles.title}>{say(title, lang)}</p>
      <svg className={styles.pencil} viewBox="0 0 160 20" aria-hidden="true">
        <path d="M4 11c14-9 24 8 38 0s22-7 36 0 24 6 38-1 26-4 40 1" pathLength={1} />
      </svg>
      <p>{line && say(line, lang)}</p>
    </div>
  )
}
