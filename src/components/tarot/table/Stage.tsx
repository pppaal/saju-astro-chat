'use client'

// 상 위의 카드들. 화면(섞기 · 뒤집기 · 읽기 · 답)이 바뀌어도 이 층은 그대로 남아, 카드가 사라지지 않고
// 다음 자리로 옮겨 간다. 자리는 places.ts 가 정하고, 여기서는 옮기고 뒤집는다(BendCard).

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { inkIdOf } from '@/lib/tarot/inkDeck/ids'
import { loadInkCard } from '@/lib/tarot/inkDeck/load'
import type { TableState } from '@/lib/tarot/table/machine'
import { say, type FaceCard } from '@/lib/tarot/table/types'
import { BendCard } from './BendCard'
import { InkBack, InkFace } from './InkFace'
import { cardOutline } from './outline'
import { placeOf, tableWidth, type Place, type TableView } from './places'
import { pictureOf, pressAhead, sharpWidth } from './pressed'
import type { RowShow, ScreenProps } from './props'
import styles from './Stage.module.css'
import type { Opening, OpeningControl } from './useOpening'

/** 상이 보는 것. 오늘의 카드(DailyCard)도 한 장짜리 상으로 쓴다. */
export type StageState = Pick<
  TableState,
  'step' | 'count' | 'seats' | 'picks' | 'turned' | 'at' | 'reading'
> & { readonly drawn: readonly FaceCard[] | null }

function viewOf(state: StageState): TableView | null {
  switch (state.step) {
    case 'mix':
    case 'choose':
    case 'signIn':
    case 'deal':
      return 'seats'
    case 'turn':
    case 'read':
      return 'open'
    case 'answer':
      return 'row'
    default:
      return null
  }
}

/** 보는 카드가 맨 위, 기다리는 카드는 차례대로 그 밑. */
const layerOf = (i: number, state: StageState): number =>
  i === state.at ? state.count + 1 : state.count - i

const at = ({ x, y, w, r }: Place): CSSProperties => ({
  width: w,
  transform: `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${r}deg)`,
})

export interface StageProps
  extends Pick<ScreenProps, 'lang' | 'size' | 'calm' | 'turnNext'>, OpeningControl {
  readonly state: StageState
  /** 섞기 화면이 알려 준 출발 자리. */
  readonly origins: ReadonlyMap<number, Place>
  /** 리더가 가리키는 곳(지금 보는 카드). */
  readonly spot: string | null
  /** 답 위의 카드 줄에 보여 줄 것. */
  readonly row?: RowShow | null
}

/** 고른 카드가 자기 자리로 날아가는 시간. */
export const FLIGHT_MS = 420

function Flight({ from, children }: { from: Place | undefined; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // 처음 놓일 때 한 번만: 골랐던 곳에서 자기 자리로 날아온다.
  useLayoutEffect(() => {
    const el = ref.current?.parentElement
    if (!el || !from || typeof el.animate !== 'function') return
    const { width, transform } = at(from)
    el.animate([{ width: `${width}px`, transform }, {}], {
      duration: FLIGHT_MS,
      easing: 'cubic-bezier(.2,.8,.2,1)',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 앉은 뒤에는 다시 날지 않는다
  }, [])
  return (
    <div ref={ref} className={styles.still}>
      {children}
    </div>
  )
}

/**
 * 뒤집을 때 기다리지 않게 미리 찍어 둔다. 뒷면은 카드를 고르기 전에, 앞면은 앞 카드를 읽는 동안에.
 * 첫 카드는 엎어진 채 자리에 앉은 다음에(움직이는 동안 찍으면 그 움직임이 끊긴다).
 */
function usePressAhead(state: StageState, openWidth: number | null, opening: Opening): void {
  const { drawn, step, turned } = state
  useEffect(() => {
    drawn?.forEach(({ card }) => {
      const id = inkIdOf(card.id)
      if (id) void loadInkCard(id)
    })
  }, [drawn])

  const waiting = step === 'turn' || (step === 'read' && !opening)
  const next = waiting ? drawn?.[turned]?.card.id : undefined
  const early = step === 'askBack'
  useEffect(() => {
    if (!openWidth || (next === undefined && !early)) return
    const id = early ? 'back' : inkIdOf(next ?? -1)
    const px = sharpWidth(openWidth)
    let live = true
    const timer = window.setTimeout(async () => {
      const card = id && (await loadInkCard(id))
      if (!live || !card) return
      await pressAhead(card, px, () => live)
      if (live && early) pictureOf(card, px)
    }, 500)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [next, early, openWidth])
}

export function Stage(props: StageProps) {
  const { state, lang, size, calm, origins, spot, turnNext, opening, hurried, drawn, goOn } = props
  const row = props.row ?? null
  // 카드가 다 넘어가 빈 앞면이 보인다 → 그림이 떠오른다.
  const [flat, setFlat] = useState(false)
  if (flat && opening !== 'over') setFlat(false)

  const view = viewOf(state)
  const openWidth = size && placeOf(0, 'open', state.seats, size).w
  usePressAhead(state, openWidth, opening)
  if (!view || !size || openWidth === null) return null

  const reading = state.step === 'read' && !opening
  const bending = !calm && (state.step === 'turn' || (opening === 'over' && !flat))
  return (
    <div className={calm ? styles.calm : styles.stage} data-view={view}>
      {(view === 'seats' || state.turned === 0) &&
        state.seats.map((seat, i) => {
          const place = placeOf(i, 'seats', state.seats, size)
          return (
            <div
              key={seat.id}
              className={styles.seat}
              // 자리는 반듯하고 카드만 조금 기운다. 그래서 놓은 카드 밑으로 점선이 살짝 보인다.
              style={at({ ...place, r: 0 })}
              data-seat={i}
              data-gone={view !== 'seats' || undefined}
            >
              <svg aria-hidden="true">
                <path d={cardOutline(i, place.w)} />
              </svg>
              {state.count <= 3 && <span className={styles.label}>{say(seat.name, lang)}</span>}
            </div>
          )
        })}
      {state.picks.map((pick, i) => {
        const place = placeOf(i, view, state.seats, size, {
          at: state.at,
          reading,
        })
        const card = i < state.turned ? state.drawn?.[i] : undefined
        const isOpen = view === 'open' && i === state.at
        const ink = isOpen && opening === 'over' ? (flat ? 'draw' : 'blank') : undefined
        return (
          <div
            key={pick}
            className={styles.card}
            style={{ ...at(place), zIndex: view === 'open' ? layerOf(i, state) : undefined }}
            data-card={i}
          >
            <Flight from={calm ? undefined : origins.get(i)}>
              {card ? (
                <InkFace
                  card={card.card}
                  isReversed={card.isReversed}
                  width={place.w}
                  lang={lang}
                  ink={ink}
                  from={state.reading.cards[i]?.looks[0]?.spot}
                  drawMs={state.turned === 1 ? 1550 : 1250}
                  hurried={hurried}
                  onDrawn={drawn}
                  spot={isOpen ? spot : view === 'row' ? row?.spots.get(i) : null}
                />
              ) : (
                <InkBack width={place.w} />
              )}
            </Flight>
            {isOpen && bending && (
              <BendCard
                width={place.w}
                room={tableWidth(size)}
                over={opening === 'over'}
                tapTurns={state.turned > 0}
                onTurn={turnNext}
                onFlat={() => setFlat(true)}
              />
            )}
          </div>
        )
      })}
      {opening && <div className={styles.skip} onClick={goOn} />}
    </div>
  )
}
