'use client'

// 카드가 다 놓인 뒤: 손님이면 로그인, 로그인했으면 서버가 뽑는 동안 잠깐.
// 여기 있는 것은 자리만 잡은 최소한의 화면이다. 로그인 칸은 지금 쓰는 것(약관 확인 포함) 그대로다.

import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'
import type { DealProblem } from '@/lib/tarot/table/machine'
import { say, type Pair } from '@/lib/tarot/table/types'
import type { ScreenProps } from './props'
import styles from './TarotTable.module.css'
import { TRY_AGAIN } from './words'

const SIGN_IN: Pair = { en: 'Sign in and we’ll turn them.', ko: '로그인하면 바로 뒤집어요.' }
const MOMENT: Pair = { en: 'One moment.', ko: '잠시만요.' }
const PROBLEM: Record<Exclude<DealProblem, 'signIn'>, Pair> = {
  credits: {
    en: 'You’re out of credits. Nothing was used.',
    ko: '크레딧이 모자라요. 쓰인 크레딧은 없어요.',
  },
  busy: {
    en: 'It’s busy right now. Give it a minute. Nothing was used.',
    ko: '지금은 붐벼요. 잠시 뒤에 다시 해 주세요. 쓰인 크레딧은 없어요.',
  },
  error: {
    en: 'That didn’t go through. Nothing was used.',
    ko: '잘 안 됐어요. 쓰인 크레딧은 없어요.',
  },
}

export function SignInScreen({ state, send, lang }: ScreenProps) {
  if (state.step === 'signIn') {
    return (
      <section className={styles.low}>
        <h1 className={styles.title}>{say(SIGN_IN, lang)}</h1>
        <GoogleLoginPanel locale={lang} callbackUrl="/tarot" variant="light" />
      </section>
    )
  }
  const problem = state.dealProblem
  if (!problem || problem === 'signIn') {
    return (
      <p className={styles.low} aria-live="polite">
        {say(MOMENT, lang)}
      </p>
    )
  }
  return (
    <section className={styles.low} role="alert">
      <p>{say(PROBLEM[problem], lang)}</p>
      <button type="button" className={styles.button} onClick={() => send({ type: 'DEAL_AGAIN' })}>
        {say(TRY_AGAIN, lang)}
      </button>
    </section>
  )
}
