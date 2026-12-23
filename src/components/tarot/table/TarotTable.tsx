'use client'

// 새 타로 테이블(TAROT_TABLE). 단계마다 화면 하나를 고르고, 카드(Stage)는 그 아래에 계속 놓아 둔다.
// 화면은 저마다 파일이 하나씩이라 따로 만들고 따로 고칠 수 있다.

import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { useSession } from 'next-auth/react'
import { useI18n } from '@/i18n/I18nProvider'
import { enabledLocale } from '@/i18n/localeSwitch'
import { tableApi } from '@/lib/tarot/table/client'
import type { TableApi } from '@/lib/tarot/table/api'
import type { TableStep } from '@/lib/tarot/table/machine'
import { AnswerScreen } from './AnswerScreen'
import { AskBackScreen } from './AskBackScreen'
import { CareScreen } from './CareScreen'
import { inkSans, inkSerif } from './fonts'
import { KeepScreen } from './KeepScreen'
import { MixScreen } from './MixScreen'
import type { Place, TableSize } from './places'
import type { ScreenProps } from './props'
import { ReadScreen } from './ReadScreen'
import { SignInScreen } from './SignInScreen'
import { Stage } from './Stage'
import { StartScreen } from './StartScreen'
import { TableBar } from './TableBar'
import styles from './TarotTable.module.css'
import { useTable } from './useTable'

const SCREENS: Record<TableStep, ComponentType<ScreenProps>> = {
  ask: StartScreen,
  split: AskBackScreen,
  askBack: AskBackScreen,
  mix: MixScreen,
  choose: MixScreen,
  signIn: SignInScreen,
  deal: SignInScreen,
  turn: ReadScreen,
  read: ReadScreen,
  answer: AnswerScreen,
  keep: KeepScreen,
  care: CareScreen,
}

const NO_ORIGINS: ReadonlyMap<number, Place> = new Map()

function useCalm(): boolean {
  const [calm, setCalm] = useState(false)
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return
    const read = () => setCalm(query.matches)
    read()
    query.addEventListener('change', read)
    return () => query.removeEventListener('change', read)
  }, [])
  return calm
}

export default function TarotTable({ api = tableApi }: { readonly api?: TableApi }) {
  const { locale } = useI18n()
  const lang = enabledLocale(locale)
  const { status } = useSession()
  const signedIn = status === 'authenticated'
  const { state, send, turnNext, tryAgain } = useTable({ api, lang, signedIn })
  const calm = useCalm()

  const room = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<TableSize | null>(null)
  useEffect(() => {
    const el = room.current
    if (!el) return
    const read = () => setSize({ width: el.clientWidth, height: el.clientHeight })
    read()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const [origins, setOrigins] = useState(NO_ORIGINS)
  const cameFrom = useCallback((index: number, place: Place) => {
    setOrigins((before) => new Map(before).set(index, place))
  }, [])

  // 동그라미는 가리킨 카드에만 남는다.
  const [pointed, setPointed] = useState<{ card: number; spot: string } | null>(null)
  const { at } = state
  const pointAt = useCallback(
    (spot: string | null) => setPointed(spot ? { card: at, spot } : null),
    [at]
  )

  const screen: ScreenProps = {
    state,
    send,
    lang,
    signedIn,
    size,
    calm,
    turnNext,
    tryAgain,
    cameFrom,
    pointAt,
  }
  const Screen = SCREENS[state.step]
  return (
    <div
      className={`${styles.table} ${inkSerif.variable} ${inkSans.variable}`}
      data-step={state.step}
      lang={lang}
    >
      <div ref={room} className={styles.room} />
      <Stage
        state={state}
        lang={lang}
        size={size}
        calm={calm}
        origins={origins}
        spot={pointed?.card === at ? pointed.spot : null}
      />
      <TableBar {...screen} />
      <div className={styles.screen}>
        <Screen {...screen} />
      </div>
    </div>
  )
}
