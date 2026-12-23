'use client'

// 카드보다 사람이 먼저. 위기 표현이 보이면 어느 단계에서든 이 화면으로 온다. 첫 문단은 상담사와 같은
// 안내(crisisMessage)이고, 그 아래 번호는 누르면 바로 걸리거나 문자가 열린다.
// 언어는 화면이 아니라 그 사람이 쓴 말을 따른다(readerLang).

import { crisisMessage } from '@/lib/safety/crisis'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import styles from './CareScreen.module.css'
import type { ScreenProps } from './props'

const LEAVE_THE_CARDS: Pair = {
  en: 'Let’s leave the cards for now.',
  ko: '카드는 잠시 내려놓을게요.',
}
const ELSEWHERE: Pair = {
  en: 'These are US numbers. Anywhere else, call your local emergency number.',
  ko: '다른 나라에 있다면 그곳의 긴급 번호로 전화해 주세요.',
}
const NOTHING_TURNED: Pair = {
  en: 'No card was turned and no credit was used.',
  ko: '카드는 뒤집지 않았고, 크레딧도 쓰이지 않았어요.',
}
const NOTHING_USED: Pair = { en: 'No credit was used.', ko: '크레딧은 쓰이지 않았어요.' }
const NOT_MEANT: Pair = {
  en: 'That isn’t what I meant, go back',
  ko: '그런 뜻이 아니었어요. 돌아가기',
}

type HelpLine = readonly [href: string, call: string, who: string]

const LINES: Record<TableLang, readonly HelpLine[]> = {
  en: [
    ['tel:988', 'Call 988', 'If you might hurt yourself, or can’t see a way through'],
    ['sms:988', 'Text 988', 'The same people, if you’d rather not talk out loud'],
    ['sms:741741?&body=HOME', 'Text HOME to 741741', 'A trained counselor who writes back'],
    ['tel:18007997233', 'Call 1-800-799-7233', 'If someone close to you hurts or scares you'],
    ['sms:88788?&body=START', 'Text START to 88788', 'The same people, if calling isn’t safe'],
    ['tel:911', 'Call 911', 'If you or someone else is in danger this minute'],
  ],
  ko: [
    ['tel:109', '109에 전화하기', '자살예방상담전화. 죽고 싶거나 길이 안 보일 때'],
    ['tel:1366', '1366에 전화하기', '여성긴급전화. 가까운 사람이 때리거나 겁을 줄 때'],
    ['tel:112', '112에 전화하기', '나나 다른 사람이 지금 위험할 때'],
    ['tel:119', '119에 전화하기', '다쳤거나 약을 먹었을 때'],
    ['tel:988', '988에 전화하기', '지금 미국에 있을 때'],
  ],
}

export function CareScreen({ state, send }: ScreenProps) {
  const lang = state.readerLang
  const spent =
    state.turned === 0
      ? NOTHING_TURNED
      : state.reading.refund === 'notCharged'
        ? NOTHING_USED
        : null
  return (
    <section className={styles.care} lang={lang}>
      <h1 className={styles.title} tabIndex={-1} data-focus>
        {say(LEAVE_THE_CARDS, lang)}
      </h1>
      <p className={styles.words}>{crisisMessage(lang)}</p>
      <ul className={styles.lines}>
        {LINES[lang].map(([href, call, who]) => (
          <li key={href}>
            <a href={href}>
              <b>{call}</b>
              <span>{who}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className={styles.fine}>{say(ELSEWHERE, lang)}</p>
      {spent && <p className={styles.fine}>{say(spent, lang)}</p>}
      <button type="button" className={styles.back} onClick={() => send({ type: 'BACK' })}>
        {say(NOT_MEANT, lang)}
      </button>
    </section>
  )
}
