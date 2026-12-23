'use client'

// 카드 밑(옆)의 글 상자와 그 아래 단추 줄. 말이 한 문단씩 나오고, 상자 밖으로 나가려 하면 거기서 기다린다.
// 카드를 읽는 화면과 오늘의 카드가 함께 쓴다.

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { TextPiece } from '@/lib/tarot/table/looks'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import { ReaderWords } from './ReaderWords'
import styles from './ReadScreen.module.css'
import { useArrival, type Part } from './useArrival'

const ALL_AT_ONCE: Pair = { en: 'Show it all at once', ko: '한 번에 보기' }
const SHOW_ALL: Pair = { en: 'Show it all', ko: '다 보기' }
const GO_ON: Pair = { en: 'Go on', ko: '계속' }
const FURTHER_DOWN: Pair = { en: 'Read further down', ko: '아래 더 읽기' }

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
  readonly title: string
  readonly parts: readonly Part[]
  /** 처음 듣는 말이면 하나씩 나온다. */
  readonly arrive: boolean
  /** 화면 글의 언어와, 리더가 쓴 글의 언어. */
  readonly lang: TableLang
  readonly readerLang: TableLang
  readonly calm: boolean
  readonly onLook?: (piece: TextPiece) => void
  readonly onSpot?: (spot: string) => void
  readonly onTold?: () => void
  /** 단추가 바뀌면 달라지는 값. 누른 단추가 사라졌을 때 초점을 글로 데려온다. */
  readonly moment?: string
  /** 다 말한 다음 글 끝에 덧붙이는 것. */
  readonly after?: ReactNode
  /** 다 말한 다음의 단추. */
  readonly children: ReactNode
}

export function WordsBox(props: WordsBoxProps) {
  const { title, parts, arrive, lang, readerLang, calm, onLook, onSpot, onTold } = props
  const box = useRef<HTMLDivElement>(null)
  const arrival = useArrival({ box, parts, arrive, onLook })
  const told = arrival.said >= parts.length
  const more = useMore(box, `${told} ${parts.length}`)
  useEffect(() => {
    if (told) onTold?.()
  }, [told, onTold])
  useKeepFocus(box, `${told} ${arrival.paused} ${parts.length} ${props.moment}`)
  return (
    <>
      <div
        ref={box}
        className={styles.words}
        data-cut={more.above || undefined}
        tabIndex={-1}
        lang={readerLang}
        aria-live="polite"
      >
        {title && <h2 className={styles.title}>{title}</h2>}
        <ReaderWords parts={parts} {...arrival} onSpot={onSpot} />
        {told && props.after}
      </div>
      {told && more.below && (
        <button
          type="button"
          className={styles.more}
          aria-label={say(FURTHER_DOWN, lang)}
          onClick={() =>
            box.current?.scrollBy({
              top: box.current.clientHeight * 0.75,
              behavior: calm ? 'auto' : 'smooth',
            })
          }
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M12.2 4.5c-.5 5 .3 9.6-.2 14.6M6 13.4c2.2 1.6 4.2 3.5 6 5.7 1.7-2.3 3.6-4.2 5.9-5.8" />
          </svg>
        </button>
      )}
      <div className={styles.bar}>
        {told ? (
          props.children
        ) : (
          <>
            <button type="button" className={styles.other} onClick={arrival.all}>
              {say(arrival.paused ? SHOW_ALL : ALL_AT_ONCE, lang)}
            </button>
            {arrival.paused && (
              <button type="button" className={styles.main} onClick={arrival.goOn}>
                {say(GO_ON, lang)}
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}
