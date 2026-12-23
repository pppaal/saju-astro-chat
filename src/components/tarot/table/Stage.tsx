'use client'

// 상 위의 카드들. 화면(섞기 · 뒤집기 · 읽기 · 답)이 바뀌어도 이 층은 그대로 남아, 카드가 사라지지 않고
// 다음 자리로 옮겨 간다. 자리는 places.ts 가 정하고 여기서는 옮기기만 한다.
// 뒤집는 동작(손으로 넘기는 카드)은 이 파일 안에서 바꾼다.

import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { say } from '@/lib/tarot/table/types'
import type { TableState } from '@/lib/tarot/table/machine'
import { InkBack, InkFace } from './InkFace'
import { placeOf, type Place, type TableView } from './places'
import type { ScreenProps } from './props'
import styles from './Stage.module.css'

function viewOf(state: TableState): TableView | null {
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
const layerOf = (i: number, state: TableState): number =>
  i === state.at ? state.count + 1 : state.count - i

const at = ({ x, y, w, r }: Place): CSSProperties => ({
  width: w,
  transform: `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${r}deg)`,
})

export interface StageProps extends Pick<ScreenProps, 'state' | 'lang' | 'size' | 'calm'> {
  /** 섞기 화면이 알려 준 출발 자리. */
  readonly origins: ReadonlyMap<number, Place>
  /** 리더가 가리키는 곳(지금 보는 카드). */
  readonly spot: string | null
}

function Flight({ from, children }: { from: Place | undefined; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // 처음 놓일 때 한 번만: 골랐던 곳에서 자기 자리로 날아온다.
  useLayoutEffect(() => {
    const el = ref.current?.parentElement
    if (!el || !from || typeof el.animate !== 'function') return
    const { width, transform } = at(from)
    el.animate([{ width: `${width}px`, transform }, {}], {
      duration: 420,
      easing: 'cubic-bezier(.2,.8,.2,1)',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 앉은 뒤에는 다시 날지 않는다
  }, [])
  return <div ref={ref}>{children}</div>
}

export function Stage({ state, lang, size, calm, origins, spot }: StageProps) {
  const view = viewOf(state)
  if (!view || !size) return null
  const open = { at: state.at, reading: state.step === 'read' }
  return (
    <div className={calm ? styles.calm : styles.stage}>
      {view === 'seats' &&
        state.seats.map((seat, i) => {
          const place = placeOf(i, 'seats', state.seats, size)
          return (
            <div key={seat.id} className={styles.seat} style={at(place)} data-seat={i}>
              {state.count <= 3 && <span className={styles.label}>{say(seat.name, lang)}</span>}
            </div>
          )
        })}
      {state.picks.map((pick, i) => {
        const place = placeOf(i, view, state.seats, size, open)
        const card = i < state.turned ? state.drawn?.[i] : undefined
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
                  spot={view === 'open' && i === state.at ? spot : null}
                />
              ) : (
                <InkBack width={place.w} />
              )}
            </Flight>
          </div>
        )
      })}
    </div>
  )
}
