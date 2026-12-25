'use client'

// 카드보다 사람이 먼저. 도움이 먼저인 말(care.ts)이 보이면 어느 단계에서든 이 화면으로 온다. 첫 문단은
// 스스로를 해치려는 말이면 상담사와 같은 안내(crisisMessage), 누가 때리거나 겁을 준다는 말이면 그에 맞는
// 말이다. 가장 맞는 번호가 맨 위에 오고, 번호는 누르면 바로 걸리거나 문자가 열린다.
// 언어는 화면이 아니라 그 사람이 쓴 말을 따른다(readerLang).

import { Button } from '@/components/site/Button'
import { crisisMessage } from '@/lib/safety/crisis'
import type { CareKind } from '@/lib/tarot/table/care'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import styles from './CareScreen.module.css'
import type { ScreenProps } from './props'

const LEAVE_THE_CARDS: Pair = {
  en: 'Let’s leave the cards for now.',
  ko: '카드는 잠시 내려놓을게요.',
}
const HURT_AT_HOME: Pair = {
  en: 'What you wrote sounds like someone is hurting you or scaring you. That isn’t your fault, and you deserve to be safe. You can call or text people who know this well, free and in private, day or night. You don’t have to decide anything first.',
  ko: '적어 주신 말을 보니 누군가 때리거나 겁을 주고 있는 것 같아요. 당신 잘못이 아니에요. 안전하게 지낼 자격이 있어요. 이런 일을 잘 아는 분들이 밤낮없이 무료로, 비밀을 지키며 들어 줘요. 아무것도 정하지 않았어도 괜찮아요.',
}
const WATCHED: Pair = {
  en: 'If someone checks your phone, use another one if you can, and close this page when you’re done.',
  ko: '누군가 휴대폰을 들여다본다면 되도록 다른 전화를 쓰고, 다 본 뒤에는 이 화면을 닫아 주세요.',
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

const SELF: Record<TableLang, readonly HelpLine[]> = {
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

const HOME: Record<TableLang, readonly HelpLine[]> = {
  en: [
    ['tel:911', 'Call 911', 'If you’re in danger this minute'],
    ['tel:18007997233', 'Call 1-800-799-7233', 'The National Domestic Violence Hotline'],
    ['sms:88788?&body=START', 'Text START to 88788', 'The same people, if calling isn’t safe'],
    ['tel:18004224453', 'Call 1-800-422-4453', 'If you’re under 18, or a child is being hurt'],
    ['tel:988', 'Call or text 988', 'If you might hurt yourself, or can’t see a way through'],
  ],
  ko: [
    ['tel:112', '112에 전화하기', '지금 위험할 때. 아이가 맞고 있을 때도'],
    ['tel:1366', '1366에 전화하기', '여성긴급전화. 가까운 사람이 때리거나 겁을 줄 때'],
    ['tel:109', '109에 전화하기', '자살예방상담전화. 죽고 싶거나 길이 안 보일 때'],
    [
      'tel:18007997233',
      '1-800-799-7233에 전화하기',
      '지금 미국에 있을 때. 통역을 부탁할 수 있어요',
    ],
  ],
}

const HELP: Record<CareKind, typeof SELF> = { self: SELF, home: HOME }

export function CareScreen({ state, send }: ScreenProps) {
  const lang = state.readerLang
  const kind = state.careKind ?? 'self'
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
      <p className={styles.words}>
        {kind === 'home' ? say(HURT_AT_HOME, lang) : crisisMessage(lang)}
      </p>
      <ul className={styles.lines}>
        {HELP[kind][lang].map(([href, call, who]) => (
          <li key={href}>
            <a href={href}>
              <b>{call}</b>
              <span>{who}</span>
            </a>
          </li>
        ))}
      </ul>
      {kind === 'home' && <p className={styles.fine}>{say(WATCHED, lang)}</p>}
      <p className={styles.fine}>{say(ELSEWHERE, lang)}</p>
      {spent && <p className={styles.fine}>{say(spent, lang)}</p>}
      <Button kind="quiet" onClick={() => send({ type: 'BACK' })}>
        {say(NOT_MEANT, lang)}
      </Button>
    </section>
  )
}
