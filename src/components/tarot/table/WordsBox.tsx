'use client'

// 카드 밑(옆)의 글 상자와 그 아래 단추 줄. 말이 한 문단씩 나오고, 상자 밖으로 나가려 하면 거기서 기다린다.
// 카드를 읽는 화면과 오늘의 카드가 함께 쓴다.

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Button } from '@/components/site/Button'
import type { TextPiece } from '@/lib/tarot/table/looks'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import { Press } from './Press'
import { ReaderWords } from './ReaderWords'
import styles from './ReadScreen.module.css'
import { useArrival, type Part } from './useArrival'

const ALL_AT_ONCE: Pair = { en: 'Show it all at once', ko: '한 번에 보기' }
const SHOW_ALL: Pair = { en: 'Show it all', ko: '다 보기' }
const GO_ON: Pair = { en: 'Go on', ko: '계속' }
const FURTHER_DOWN: Pair = { en: 'Read further down', ko: '아래 더 읽기' }
const TO_THE_TOP: Pair = { en: 'Back to the first line', ko: '첫 줄로' }

/** 누른 단추가 사라지면 초점이 문서 맨 앞으로 돌아간다. 그때만 여기로 데려온다(moment 가 비면 그대로 둔다). */
export function useKeepFocus(target: RefObject<HTMLElement | null>, moment: string): void {
  useEffect(() => {
    if (!moment) return
    if (document.activeElement && document.activeElement !== document.body) return
    target.current?.focus({ preventScroll: true })
  }, [target, moment])
}

/** 글 상자의 위와 아래에 안 보이는 글이 있는지. */
function useMore(box: RefObject<HTMLElement | null>, moment: string) {
  const [more, setMore] = useState({ above: false, below: false })
  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => {
      const above = el.scrollTop > 6
      // 글 아래에는 빈 자리(26px)가 있다. 그 자리만 잘린 것은 안 보이는 글이 아니다.
      const below = el.scrollHeight - el.scrollTop - el.clientHeight > 14
      setMore((now) => (now.above === above && now.below === below ? now : { above, below }))
    }
    read()
    el.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', read)
    return () => {
      el.removeEventListener('scroll', read)
      window.removeEventListener('resize', read)
    }
  }, [box, moment])
  return more
}

export interface WordsBoxProps {
  /** 글 위에 크게 놓는 한 줄. 오늘의 카드에만 있다. */
  readonly title?: string
  /** 카드의 말보다 먼저 하는 말. */
  readonly before?: string
  readonly parts: readonly Part[]
  /** 카드의 말이 아직 오지 않았으면 그 자리에 서 있는 것. 같은 상자라, 와도 읽던 자리가 그대로다. */
  readonly waiting?: ReactNode
  /** 처음 듣는 말이면 하나씩 나오고, 다음 단추는 그 말이 화면에 나온 다음이다. */
  readonly fresh: boolean
  /** 화면 글의 언어와, 리더가 쓴 글의 언어. */
  readonly lang: TableLang
  readonly readerLang: TableLang
  readonly calm: boolean
  readonly onLook?: (piece: TextPiece) => void
  readonly onSpot?: (spot: string) => void
  readonly onTold?: () => void
  /** 다 말한 다음 글 끝에 덧붙이는 것. */
  readonly after?: ReactNode
  /** 다 말한 다음의 단추. */
  readonly children: ReactNode
}

/** 전화 한 화면을 다 채우는 여는 말. 한국어는 같은 글자 수가 두 배쯤 길다. */
const isLong = (text: string, lang: TableLang) => text.length > (lang === 'ko' ? 150 : 300)

export function WordsBox(props: WordsBoxProps) {
  const { title, before, parts, waiting, lang, readerLang, calm, onLook, onSpot, onTold } = props
  const box = useRef<HTMLDivElement>(null)
  const [fresh] = useState(props.fresh)
  const [arrive] = useState(fresh && !calm)
  const arrival = useArrival({ box, parts, arrive, onLook })
  const told = !waiting && arrival.said >= parts.length
  const more = useMore(box, `${told} ${parts.length} ${Boolean(before)}`)
  /** 못 본 글이 밑에 있다. 다음 카드보다 먼저다. */
  const goesOn = waiting ? more.below : arrival.paused || (fresh && arrival.ahead)
  useEffect(() => {
    if (told) onTold?.()
  }, [told, onTold])
  // 글 위에 떠 있으면 마지막 낱말을 가린다. 단추 줄에 두고, 다 내려가면 위를 가리킨다 — 사라지면 그 자리에
  // 온 단추를 잘못 누른다.
  const onMore = () => {
    const el = box.current
    const behavior = calm ? 'auto' : 'smooth'
    if (more.below) el?.scrollBy({ top: el.clientHeight * 0.75, behavior })
    else el?.scrollTo({ top: 0, behavior })
  }
  useKeepFocus(box, `${told} ${goesOn} ${parts.length}`)
  return (
    <div className={styles.lower}>
      <div
        ref={box}
        className={styles.words}
        data-cut={more.above || undefined}
        data-before={before ? '' : undefined}
        tabIndex={-1}
        lang={readerLang}
        aria-live="polite"
      >
        {before && (
          <p className={styles.opening} data-long={isLong(before, readerLang) || undefined}>
            {before}
          </p>
        )}
        {title && <h2 className={styles.title}>{title}</h2>}
        <ReaderWords parts={parts} {...arrival} onSpot={onSpot} />
        {waiting}
        {told && props.after}
      </div>
      <div className={styles.bar}>
        {told && !goesOn ? (
          <>
            {props.children}
            {(more.below || more.above) && (
              <Press
                className={styles.more}
                data-up={!more.below || undefined}
                aria-label={say(more.below ? FURTHER_DOWN : TO_THE_TOP, lang)}
                onClick={onMore}
              >
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                  <path d="M12.2 4.5c-.5 5 .3 9.6-.2 14.6M6 13.4c2.2 1.6 4.2 3.5 6 5.7 1.7-2.3 3.6-4.2 5.9-5.8" />
                </svg>
              </Press>
            )}
          </>
        ) : (
          <>
            {!told && !waiting && (
              <Button kind="second" wide onClick={arrival.all}>
                {say(goesOn ? SHOW_ALL : ALL_AT_ONCE, lang)}
              </Button>
            )}
            {goesOn && (
              <Button wide onClick={arrival.goOn}>
                {say(GO_ON, lang)}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
