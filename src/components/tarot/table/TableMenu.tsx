'use client'

// 사이트 메뉴의 맨 위에 상이 더하는 것: 소리, 움직임, 상 안의 다른 곳으로 가는 길. 그 아래는 다른 페이지와
// 똑같은 메뉴다(저장된 리딩은 로그인한 사람의 줄에 있다).

import type { ReactNode } from 'react'
import { SmartLink } from '@/components/site/SmartLink'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import { play, setFeel, useSound } from './feel'
import { Press } from './Press'
import { Switch } from './Switch'
import styles from './TableMenu.module.css'
import { useBackCloses } from './useBackButton'

const SOUND: Pair = { en: 'Sound', ko: '소리' }
const LESS_MOTION: Pair = { en: 'Less motion', ko: '움직임 줄이기' }
export const TODAYS_CARD: MenuLink = {
  href: '/tarot/daily',
  words: { en: 'Today’s free card', ko: '오늘의 무료 카드' },
}
export const ASK_A_QUESTION: MenuLink = {
  href: '/tarot',
  words: { en: 'Ask a question', ko: '질문하기' },
}
const ALL_CARDS: MenuLink = {
  href: '/tarot/cards',
  words: { en: 'All 78 cards', ko: '카드 78장 보기' },
}

export interface MenuLink {
  readonly href: string
  readonly words: Pair
}

export function MenuButton(props: { onClick: () => void; children: ReactNode }) {
  return <Press {...props} className={styles.row} />
}

export interface TableMenuProps {
  readonly lang: TableLang
  readonly calm: boolean
  readonly close: () => void
  /** 상과 오늘의 카드는 서로에게 가는 길을 보여 준다. */
  readonly other?: MenuLink
  readonly children?: ReactNode
}

export function TableMenu({ lang, calm, close, other = TODAYS_CARD, children }: TableMenuProps) {
  const sound = useSound()
  useBackCloses(close)
  return (
    <div className={styles.top}>
      <Switch
        className={styles.set}
        label={say(SOUND, lang)}
        on={sound}
        onChange={(on) => {
          setFeel({ sound: on })
          play('flip')
        }}
      />
      <Switch
        className={styles.set}
        label={say(LESS_MOTION, lang)}
        on={calm}
        onChange={(on) => setFeel({ calm: on })}
      />
      {children}
      {[other, ALL_CARDS].map(({ href, words }) => (
        <SmartLink key={href} href={href} prefetch={false} onClick={close} className={styles.row}>
          {say(words, lang)}
        </SmartLink>
      ))}
    </div>
  )
}
