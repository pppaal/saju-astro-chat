'use client'

// 섞고, 떼고, 자리마다 한 장씩 놓는다. 더미는 PileCanvas 가, 놓인 카드는 Stage 가 그린다. 이 화면은 말과
// 단추를 맡고, 손이 닿은 곳을 더미에게 전한다.
// 카드는 서버가 뽑는다. 화면 글에서 "당신이 고른 카드"라고 말하지 않는다.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/site/Button'
import { DECK_PLACES, nextSeat, tableReducer, type TableEvent } from '@/lib/tarot/table/machine'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import { cardsWord, CountSheet } from './CountSheet'
import { buzz, play } from './feel'
import { KeyPicker, MixHands } from './MixHands'
import styles from './MixScreen.module.css'
import { mixLines, roomFor, type Hand, type MixLines } from './mixWords'
import { pileRegion, WELL_MIXED, type HandDone } from './pile'
import { usePileBox } from './PileCanvas'
import type { ScreenProps } from './props'
import scene from './scene.module.css'
import { SeatMarks } from './SeatMarks'
import { FLIGHT_MS } from './Stage'
import { useMedia } from './useMedia'
import { useUnderSeats } from './useTableSize'

const FOR_ME: Pair = { en: 'Choose for me', ko: '대신 놓아 주세요' }
const CUT: Pair = { en: 'Cut the deck', ko: '덱 떼기' }
const MIX_AGAIN: Pair = { en: 'Mix again', ko: '다시 섞기' }
const KEEP: Pair = { en: 'Keep these', ko: '이대로 할게요' }
const KEEP_ONE: Pair = { en: 'Keep this one', ko: '이대로 할게요' }

/** "Choose for me" 가 한 장씩 놓는 간격(ms). */
const ONE_BY_ONE = 150
/** 뗀 부분을 옆으로 옮기고, 아래로 넣고, 부챗살로 편다. 끝나면 done. */
function useCut({ pile, calm }: Pick<ScreenProps, 'pile' | 'calm'>, done: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const busy = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])
  return () => {
    if (busy.current) return
    const finish = () => {
      busy.current = false
      done()
    }
    if (calm || !pile.alive) return finish()
    busy.current = true
    pile.setAside()
    timer.current = setTimeout(() => {
      pile.slipUnder()
      play('press')
      buzz(8)
      timer.current = setTimeout(finish, 520)
    }, 260)
  }
}

export function MixScreen(props: ScreenProps) {
  const { state, send, lang, signedIn, size, calm, pile, cameFrom } = props
  const { deck, seats, count } = state
  const full = nextSeat(state) === null
  const hand: Hand = { mouse: useMedia('(hover: hover) and (pointer: fine)'), calm }

  const [mixed, setMixed] = useState(false)
  const [touched, setTouched] = useState(false)
  const [counting, setCounting] = useState(false)
  const closeCount = useCallback(() => setCounting(false), [])
  // 바쁜 전화에서는 화면이 다시 그려지기 전에 다음 카드가 놓인다. 그래서 놓는 순간 여기에도 적어 두고,
  // 자리는 언제나 여기서 센다.
  const latest = useRef(state)
  useLayoutEffect(() => {
    latest.current = state
  }, [state])

  const room = useRef<HTMLDivElement>(null)
  usePileBox(
    room,
    (box) => {
      if (size) pile.lay(pileRegion(size, box.y, box.y + box.height))
    },
    size
  )
  const measured = size !== null
  useEffect(() => {
    if (!measured) return
    play('slide')
    if (deck === 'cut') pile.gather()
    else if (deck === 'fan') pile.spread()
    else pile.mix()
  }, [pile, deck, measured])
  useEffect(() => {
    pile.onBrush = () => play('stir')
    return () => {
      pile.onBrush = null
    }
  }, [pile])

  // 마지막 카드가 자리에 앉은 다음에야 "다 놓았어요" 라고 하고, 바꾸거나 그대로 두게 한다.
  const [landed, setLanded] = useState(true)
  useEffect(() => {
    if (!full || landed) return
    const timer = setTimeout(() => setLanded(true), FLIGHT_MS)
    return () => clearTimeout(timer)
  }, [full, landed])
  const flying = full && !landed

  const take = (id: number) => {
    const seat = nextSeat(latest.current)
    if (seat === null) return
    const choose: TableEvent = { type: 'CHOOSE', place: id }
    latest.current = tableReducer(latest.current, choose)
    setLanded(calm || !pile.alive)
    cameFrom(seat, pile.placeOf(id))
    pile.nudge(id)
    pile.point(null)
    play('slide')
    buzz(6)
    setMixed(true)
    send(choose)
  }

  const cut = useCut(props, () => {
    setMixed(true)
    send({ type: 'DECK', shape: 'fan' })
  })
  const onDone = (done: NonNullable<HandDone>) => ('take' in done ? take(done.take) : cut())

  const helping = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(helping.current), [])
  const chooseForMe = () => {
    clearTimeout(helping.current)
    const from = nextSeat(latest.current)
    if (from === null) return
    const ids = pile.some(state.swap === null ? count - from : 1)
    if (calm || !pile.alive) {
      ids.forEach((id, k) => cameFrom(from + k, pile.placeOf(id)))
      play('slide')
      return send({ type: 'CHOOSE_REST', places: ids })
    }
    const next = (k: number) => {
      // 그사이 손으로 놓았거나 되돌아갔으면 그만둔다.
      if (k === ids.length || nextSeat(latest.current) !== from + k) return
      take(ids[k])
      helping.current = setTimeout(() => next(k + 1), ONE_BY_ONE)
    }
    next(0)
  }

  const keep = () => send({ type: 'PLACED', signedIn })

  const screen = useRef<HTMLElement>(null)
  const under = useUnderSeats(screen, seats, size)
  const lines = mixLines(state, mixed, hand)
  const spread = deck === 'cut' || deck === 'fan'
  return (
    <section ref={screen} className={styles.mix} style={under}>
      <MixHands
        pile={pile}
        onDone={onDone}
        onTouch={() => setTouched(true)}
        onStir={() => {
          if (!mixed && pile.stirred > WELL_MIXED) setMixed(true)
        }}
      />
      <Words lines={lines} hold={flying} room={roomFor(state, hand)} lang={lang} />
      <div ref={room} className={styles.room}>
        {!full && (
          <KeyPicker
            pile={pile}
            lang={lang}
            cutting={deck === 'cut'}
            left={DECK_PLACES - state.picks.length}
            onDone={onDone}
          />
        )}
        {!calm && !touched && !mixed && !spread && <Hint />}
      </div>
      {size && (
        <SeatMarks
          state={state}
          size={size}
          lang={lang}
          onSwap={(index) => send({ type: 'SWAP', index })}
        />
      )}
      <div className={styles.bar} inert={flying}>
        {full && !flying ? (
          <Button onClick={keep}>{say(count === 1 ? KEEP_ONE : KEEP, lang)}</Button>
        ) : (
          <>
            <Button kind="second" compact onClick={chooseForMe}>
              {say(FOR_ME, lang)}
            </Button>
            <Button
              kind="second"
              compact
              onClick={() => send({ type: 'DECK', shape: spread ? 'loose' : 'cut' })}
            >
              {say(spread ? MIX_AGAIN : CUT, lang)}
            </Button>
            <Button kind="second" compact aria-haspopup="dialog" onClick={() => setCounting(true)}>
              {say(cardsWord(count), lang)}
            </Button>
          </>
        )}
      </div>
      {counting && (
        <CountSheet
          question={state.question}
          count={count}
          lang={lang}
          onClose={closeCount}
          onPick={(n) => {
            closeCount()
            send({ type: 'COUNT', count: n })
          }}
        />
      )}
    </section>
  )
}

const sameWords = (a: MixLines, b: MixLines): boolean =>
  a.say.en === b.say.en && a.how.en === b.how.en

/**
 * 리더의 말. 가장 긴 말의 자리를 늘 비워 둔다(room) — 말이 바뀌어도 더미가 밀리지 않는다.
 * hold = 카드가 아직 날고 있다. 하던 말을 그대로 둔다.
 */
function Words(props: {
  readonly lines: MixLines
  readonly hold: boolean
  readonly room: readonly MixLines[]
  readonly lang: TableLang
}) {
  const { hold, room, lang } = props
  const [lines, setLines] = useState(props.lines)
  if (!hold && !sameWords(lines, props.lines)) setLines(props.lines)
  return (
    <div className={`${styles.words} ${scene.after}`}>
      <div>
        <h1 className={styles.say} tabIndex={-1} data-focus aria-live="polite">
          {say(lines.say, lang)}
        </h1>
        <p className={styles.how}>{say(lines.how, lang)}</p>
      </div>
      {room.map((longest, i) => (
        <div key={i} className={styles.spare} aria-hidden="true">
          <div className={styles.say} data-words={say(longest.say, lang)} />
          <div className={styles.how} data-words={say(longest.how, lang)} />
        </div>
      ))}
    </div>
  )
}

/** 아직 손을 안 댄 사람에게: 이렇게 저으면 된다는 붉은 선. */
function Hint() {
  const swirl =
    'M166 34C126 4 40 14 30 72c-10 58 78 84 126 56 40-24 30-78-14-84-46-6-82 34-52 58 20 15 48 6 52-12'
  return (
    <svg className={styles.hint} viewBox="0 0 220 170" aria-hidden="true">
      <path d={swirl} pathLength={1} />
      <path d={swirl} pathLength={1} />
    </svg>
  )
}
