'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { animate, motion, MotionConfig, useDragControls, useMotionValue } from 'framer-motion'
import { Button } from '@/components/site/Button'
import { PICK_DECK_SIZE } from '@/lib/tarot/pendingPicks'
import { CardBack } from './cards/CardBack'
import styles from './picking.module.css'

// 부채꼴 펼침 — 비로그인 방문자가 고른 자리를 로그인 왕복 동안 ?picks= 로 보존하므로
// (pendingPicks.ts) 장수는 그쪽 상수 하나로 맞춘다.
const TOTAL_CARDS = PICK_DECK_SIZE

/** From the middle of the first card to the middle of the last one. */
const FAN_WIDTH = 1400

export interface PickingWords {
  count: (picked: number, cards: number) => string
  again: string
  row: string
  card: (n: number) => string
  picked: (n: number) => string
}

interface CardPickingScreenProps {
  words: PickingWords
  /** How many cards the reading needs. */
  cards: number
  backImage: string
  selectedIndices: number[]
  selectionOrderMap: Map<number, number>
  gameState: string
  isSpreading: boolean
  onCardClick: (index: number) => void
  onRedraw: () => void
  /** Takes the place of the deck once every card is picked: the way to sign in. */
  children?: ReactNode
}

/** The picked cards in their places, and below them the deck to pick from, spread out face down. */
export function CardPickingScreen({
  words,
  cards,
  backImage,
  selectedIndices,
  selectionOrderMap,
  gameState,
  isSpreading,
  onCardClick,
  onRedraw,
  children,
}: CardPickingScreenProps) {
  const picked = selectedIndices.length
  return (
    <div className={styles.table}>
      <ol className={cards > 5 ? `${styles.seats} ${styles.many}` : styles.seats}>
        {Array.from({ length: cards }, (_, i) => (
          <li key={i} data-picked={i < picked ? '' : undefined}>
            {i < picked ? (
              <>
                <CardBack src={backImage} width={96} first />
                <span className={styles.unseen}>{words.picked(i + 1)}</span>
              </>
            ) : (
              <span>{i + 1}</span>
            )}
          </li>
        ))}
      </ol>
      {children ?? (
        <>
          <div className={styles.state}>
            <p role="status">{words.count(picked, cards)}</p>
            <Button
              kind="second"
              compact
              onClick={onRedraw}
              // 선택 완료(>= 스프레드 카드 수) 시점부터는 드로우가 확정 — 이때 재섞기를 허용하면
              // 500ms 뒤 발화하는 fetch 와 레이스가 난다. gameState 가 'revealing' 으로 바뀌기 전
              // 창에서도 막기 위해 length 기준으로도 차단.
              disabled={picked === 0 || picked >= cards || isSpreading || gameState === 'revealing'}
            >
              {words.again}
            </Button>
          </div>
          <Fan
            words={words}
            backImage={backImage}
            order={selectionOrderMap}
            isPicked={(index) => selectedIndices.includes(index)}
            closed={picked >= cards || isSpreading}
            canPick={picked < cards}
            onCardClick={onCardClick}
          />
        </>
      )}
    </div>
  )
}

interface FanProps {
  words: PickingWords
  backImage: string
  order: Map<number, number>
  isPicked: (index: number) => boolean
  /** Nothing can be picked now. */
  closed: boolean
  canPick: boolean
  onCardClick: (index: number) => void
}

/** Where a card lies in the bow, seen from the middle. */
function placeOf(index: number) {
  const fromMiddle = index / (TOTAL_CARDS - 1) - 0.5
  return {
    x: fromMiddle * FAN_WIDTH,
    y: Math.pow(fromMiddle * 2, 2) * 55,
    rotate: fromMiddle * 35,
  }
}

function Fan({ words, backImage, order, isPicked, closed, canPick, onCardClick }: FanProps) {
  const windowRef = useRef<HTMLDivElement>(null)
  // 카드 위를 잡고 끌어도, 빈 곳을 잡고 끌어도 부채가 따라온다 — 마우스에서는 button 의 pointer
  // capture 가 framer-motion 의 drag 를 막아, 어디서 눌렀든 직접 시작시킨다.
  const drag = useDragControls()
  const x = useMotionValue(0)
  const [bound, setBound] = useState(0)

  // 양쪽 끝 카드까지 오도록 — 부채 폭(1600) + 여유 200.
  useEffect(() => {
    const width = windowRef.current?.offsetWidth
    if (width !== undefined) setBound(Math.max(0, (1600 - width) / 2 + 200))
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={windowRef}
        role="group"
        aria-label={words.row}
        className={styles.fan}
        onPointerDown={(event) => drag.start(event)}
      >
        <motion.div
          drag="x"
          dragControls={drag}
          dragListener={false}
          dragConstraints={{ left: -bound, right: bound }}
          dragElastic={0.2}
          dragTransition={{ bounceStiffness: 100, bounceDamping: 15 }}
          style={{ x }}
        >
          {Array.from({ length: TOTAL_CARDS }, (_, index) => {
            const gone = isPicked(index)
            const place = placeOf(index)
            const pickOrder = order.get(index)
            return (
              <motion.button
                key={index}
                type="button"
                aria-label={words.card(index + 1)}
                disabled={gone || closed}
                initial={{ opacity: 0, y: 150 }}
                animate={{
                  opacity: gone ? 0.35 : 1,
                  x: place.x,
                  y: gone ? place.y - 36 : place.y,
                  rotate: place.rotate,
                }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                whileHover={
                  !gone && canPick
                    ? {
                        y: place.y - 28,
                        rotate: 0,
                        zIndex: 100,
                        transition: { duration: 0.18, ease: 'easeOut' },
                      }
                    : undefined
                }
                onClick={() => onCardClick(index)}
                onPointerDown={(event) => {
                  // 짧게 누르면 onClick, 끌면 부채가 움직인다 — 어느 쪽인지는 framer 가 거리로 가른다.
                  if (!gone) drag.start(event)
                }}
                onFocus={(event) => {
                  // 키보드로 화면 밖 카드에 닿으면 부채가 그 카드를 가운데로 데려온다.
                  if (event.currentTarget.matches(':focus-visible')) animate(x, -place.x)
                }}
                className={styles.card}
                style={{ zIndex: index, pointerEvents: gone ? 'none' : 'auto' }}
              >
                <CardBack src={backImage} width={112} first={index < 4} />
                {pickOrder !== undefined && <span aria-hidden="true">{pickOrder}</span>}
              </motion.button>
            )
          })}
        </motion.div>
      </div>
    </MotionConfig>
  )
}
