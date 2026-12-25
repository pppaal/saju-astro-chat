'use client'

// 맨 위의 줄은 사이트의 머리줄(SiteHeader) 그대로다. 상에서 더하는 것은 셋: 한 단계 뒤로, 메뉴 옆의 말
// (AI 리더, 뒤집는 동안에는 몇 번째 카드인지), 메뉴 맨 위의 상 안에서 고르는 것들(TableMenu).

import type { ReactNode } from 'react'
import { IconButton } from '@/components/site/Button'
import { BackMark } from '@/components/site/icons'
import { SiteHeader } from '@/components/site/SiteHeader'
import { canGoToAnswer, type TableStep } from '@/lib/tarot/table/machine'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import type { ScreenProps } from './props'
import styles from './TableBar.module.css'
import { MenuButton, TableMenu } from './TableMenu'

const BACK: Pair = { en: 'Back', ko: '뒤로' }
const AI_READER: Pair = { en: 'An AI reader', ko: 'AI 리더' }
const TO_ANSWER: Pair = { en: 'Go straight to the answer', ko: '바로 답 보기' }
const START_OVER: Pair = { en: 'Start over', ko: '처음부터 다시' }
const cardOf = (at: number, count: number): Pair => ({
  en: `Card ${at} of ${count}`,
  ko: `${count}장 중 ${at}번째 카드`,
})

/** 카드가 정해진 뒤(deal · turn)와 첫 화면에는 돌아갈 곳이 없다. */
const NO_WAY_BACK: readonly TableStep[] = ['ask', 'deal', 'turn']

export interface BarProps {
  readonly lang: TableLang
  readonly before?: ReactNode
  readonly note: ReactNode
  readonly menuTop: (close: () => void) => ReactNode
}

/** 카드 위에 떠 있는 줄. 오늘의 카드도 쓴다. */
export function Bar({ lang, ...parts }: BarProps) {
  return (
    <div className={styles.bar} data-bar="">
      <SiteHeader locale={lang} action={null} {...parts} />
    </div>
  )
}

export function TableBar({ state, send, lang, calm }: ScreenProps) {
  const canGoBack = !NO_WAY_BACK.includes(state.step) && !(state.step === 'read' && state.at === 0)
  const turning = state.step === 'turn' || state.step === 'read'
  return (
    <Bar
      lang={lang}
      before={
        canGoBack && (
          <IconButton label={say(BACK, lang)} onClick={() => send({ type: 'BACK' })}>
            <BackMark />
          </IconButton>
        )
      }
      note={
        turning ? (
          <span className={styles.progress}>
            {state.seats.map((seat, i) => (
              <i
                key={seat.id}
                data-done={i < state.turned || undefined}
                data-now={i === state.at || undefined}
              />
            ))}
            <span className={styles.heard}>{say(cardOf(state.at + 1, state.count), lang)}</span>
          </span>
        ) : (
          say(AI_READER, lang)
        )
      }
      menuTop={(close) => (
        <TableMenu lang={lang} calm={calm} close={close}>
          {canGoToAnswer(state) && (
            <MenuButton
              onClick={() => {
                close()
                send({ type: 'TO_ANSWER' })
              }}
            >
              {say(TO_ANSWER, lang)}
            </MenuButton>
          )}
          {state.step !== 'ask' && (
            <MenuButton
              onClick={() => {
                close()
                send({ type: 'START_OVER' })
              }}
            >
              {say(START_OVER, lang)}
            </MenuButton>
          )}
        </TableMenu>
      )}
    />
  )
}
