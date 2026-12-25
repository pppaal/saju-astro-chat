'use client'

// 새 타로 테이블(TAROT_TABLE). 단계마다 화면 하나를 고르고, 카드(Stage)는 그 아래에 계속 놓아 둔다.
// 화면은 저마다 파일이 하나씩이라 따로 만들고 따로 고칠 수 있다.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type RefObject,
} from 'react'
import { useSession } from 'next-auth/react'
import { preloadSiteFonts, siteFonts } from '@/components/site/fonts'
import { MAIN_ID } from '@/components/site/RootParts'
import ground from '@/components/site/site.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import { enabledLocale } from '@/i18n/localeSwitch'
import { tableApi } from '@/lib/tarot/table/client'
import type { TableApi } from '@/lib/tarot/table/api'
import { nextSeat, type TableStep } from '@/lib/tarot/table/machine'
import { AnswerScreen } from './AnswerScreen'
import { AskBackScreen } from './AskBackScreen'
import { CareScreen } from './CareScreen'
import { ComingBack } from './ComingBack'
import { play, useCalm } from './feel'
import { inkItalic } from './fonts'
import { KeepScreen } from './KeepScreen'
import { MixScreen } from './MixScreen'
import { Pile } from './pile'
import { PileCanvas } from './PileCanvas'
import type { Place } from './places'
import type { RowShow, ScreenProps } from './props'
import { ReadScreen } from './ReadScreen'
import { SignInScreen } from './SignInScreen'
import { Stage } from './Stage'
import { StartScreen } from './StartScreen'
import { TableBar } from './TableBar'
import styles from './TarotTable.module.css'
import { useBackButton } from './useBackButton'
import { useOpening } from './useOpening'
import { useTable } from './useTable'
import { useTableSize } from './useTableSize'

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

/**
 * 화면이 바뀌면 맨 위부터 보이게 하고, 새 화면의 제목(data-focus)으로 초점을 옮긴다. 그래야 화면을 읽어
 * 주는 기능을 쓰는 사람이 무엇이 바뀌었는지 듣는다. 처음 열릴 때는 아무것도 건드리지 않는다.
 */
function useNewScreen(words: RefObject<HTMLElement | null>, screen: unknown): void {
  const shown = useRef(screen)
  useEffect(() => {
    if (shown.current === screen) return
    shown.current = screen
    if (window.scrollY > 0) window.scrollTo(0, 0)
    words.current?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true })
  }, [words, screen])
}

interface TarotTableProps {
  readonly api?: TableApi
  readonly nonce?: string
}

export default function TarotTable({ api = tableApi, nonce }: TarotTableProps) {
  preloadSiteFonts()
  const { locale } = useI18n()
  const lang = enabledLocale(locale)
  const { data, status } = useSession()
  const user = data?.user?.id ?? (status === 'loading' ? undefined : null)
  const { state, ready, send, turnNext: turn, tryAgain } = useTable({ api, lang, user })
  useBackButton(state, send, ready)
  const turnNext = useCallback(() => {
    play('flip')
    turn()
  }, [turn])
  const calm = useCalm()
  const opening = useOpening(state, calm)

  const room = useRef<HTMLDivElement>(null)
  const size = useTableSize(room)

  const [pile] = useState(() => new Pile())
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
  const [row, showRow] = useState<RowShow | null>(null)

  const screen: ScreenProps = {
    state,
    send,
    lang,
    signedIn: Boolean(user),
    size,
    calm,
    pile,
    opening: opening.opening,
    turnNext,
    tryAgain,
    cameFrom,
    pointAt,
    showRow,
  }
  const Screen = SCREENS[state.step]
  const words = useRef<HTMLElement>(null)
  useNewScreen(words, Screen)
  // 하던 자리를 되살리는 것(useTable)과 같은 때에 걷는다. 누구의 자리인지 기다리는 동안에는 덮어 둔다.
  const table = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    table.current?.toggleAttribute('data-back', !ready)
  }, [ready])
  return (
    <div
      ref={table}
      className={`${siteFonts} ${ground.ground} ${styles.table} ${inkItalic}`}
      data-paper=""
      data-step={state.step}
      data-next={nextSeat(state) ?? undefined}
      data-calm={calm || undefined}
      lang={lang}
      suppressHydrationWarning
    >
      <ComingBack lang={lang} nonce={nonce} waiting={!ready} />
      <div ref={room} className={styles.room}>
        <i aria-hidden="true" />
      </div>
      <PileCanvas state={state} size={size} calm={calm} pile={pile} />
      <Stage
        state={state}
        lang={lang}
        size={size}
        calm={calm}
        origins={origins}
        spot={pointed?.card === at ? pointed.spot : null}
        row={row}
        turnNext={turnNext}
        {...opening}
      />
      <TableBar {...screen} />
      <main id={MAIN_ID} ref={words} className={styles.screen}>
        <Screen {...screen} />
      </main>
    </div>
  )
}
