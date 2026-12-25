'use client'

// 첫 화면: 무슨 일이 마음에 걸리는지 묻는다. 그 밖의 것은 예시 넷과 오늘의 무료 카드뿐이다.

import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/site/Button'
import { costOf } from '@/lib/tarot/table/machine'
import { LIMITS, say, type Pair, type TableCount } from '@/lib/tarot/table/types'
import { Arrow } from './Arrow'
import { InkBack } from './InkFace'
import { usePileBox } from './PileCanvas'
import { isBeside } from './places'
import { Press } from './Press'
import type { ScreenProps } from './props'
import scene from './scene.module.css'
import styles from './StartScreen.module.css'
import { creditsWord } from './words'

const ASK: Pair = { en: 'What’s on your mind?', ko: '무슨 생각을 하고 있어요?' }
const HINT: Pair = {
  en: 'Say it the way you’d tell a friend.',
  ko: '친구에게 말하듯 적어 보세요.',
}
const LABEL: Pair = { en: 'Your question', ko: '질문' }
const START: Pair = { en: 'Start my reading', ko: '리딩 시작하기' }
const EXAMPLES: Pair = { en: 'Examples', ko: '예시' }
const DAILY: Pair = { en: 'Today’s card is free', ko: '오늘의 카드는 무료예요' }
const DAILY_HOW: Pair = {
  en: 'Turn it over. No sign-in.',
  ko: '뒤집어 보세요. 로그인은 필요 없어요.',
}

/** 누르면 그 질문이 그대로 적힌다. 고쳐 쓸 수도 있다. */
const CHIPS: ReadonlyArray<{ readonly chip: Pair; readonly question: Pair }> = [
  {
    chip: { en: 'Will my ex reach out?', ko: '전 애인이 연락할까?' },
    question: { en: 'Will my ex reach out again?', ko: '전 애인이 다시 연락할까요?' },
  },
  {
    chip: { en: 'Stay or look?', ko: '있을까, 옮길까?' },
    question: {
      en: 'Should I stay in this job or start looking?',
      ko: '지금 회사에 남을까요, 다른 데를 알아볼까요?',
    },
  },
  {
    chip: { en: 'Money’s tight', ko: '돈이 빠듯해' },
    question: { en: 'Why does money feel so tight lately?', ko: '요즘 왜 이렇게 돈이 빠듯할까요?' },
  },
  {
    chip: { en: 'What should I hear?', ko: '들어야 할 말은?' },
    question: { en: 'What do I need to hear right now?', ko: '지금 제가 들어야 할 말은 뭘까요?' },
  },
]

const HOW_MANY: Record<TableCount, Pair> = {
  1: { en: 'One card', ko: '카드 한 장' },
  3: { en: 'Three cards', ko: '카드 세 장' },
  5: { en: 'Five cards', ko: '카드 다섯 장' },
  7: { en: 'Seven cards', ko: '카드 일곱 장' },
}
/** 쓰이는 값과, 언제 쓰이는지. */
function costLine(count: TableCount): Pair {
  const n = costOf(count)
  const cards = HOW_MANY[count]
  const first = count === 1 ? 'it' : 'the first one'
  return {
    en: `${cards.en}, ${creditsWord(n).en}. You only use ${n === 1 ? 'it' : 'them'} when you turn ${first}.`,
    ko: `${cards.ko}, ${creditsWord(n).ko}. ${count === 1 ? '카드를' : '첫 카드를'} 뒤집을 때 쓰여요.`,
  }
}

/** 예시를 한 글자씩 적는다. 움직임을 줄인 사람에게는 한 번에. */
function useTyping(set: (text: string) => void, calm: boolean) {
  const job = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const whole = useRef<string | null>(null)
  const stop = useCallback(() => {
    clearInterval(job.current)
    whole.current = null
  }, [])
  useEffect(() => stop, [stop])
  const type = useCallback(
    (text: string) => {
      stop()
      if (calm) return set(text)
      let shown = 0
      whole.current = text
      job.current = setInterval(() => {
        shown += 2
        set(text.slice(0, shown))
        if (shown >= text.length) stop()
      }, 16)
    },
    [calm, set, stop]
  )
  return { type, stop, whole }
}

export function StartScreen({ state, send, lang, size, calm, pile }: ScreenProps) {
  const [question, setQuestion] = useState(state.question)
  const { type, stop, whole } = useTyping(setQuestion, calm)
  const ready = question.trim().length > 2

  // 느린 휴대폰에서는 이 코드가 깨어나기 전에 벌써 적기 시작한 사람이 있다. 그 글을 지우지 않고 이어받는다.
  const box = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    if (box.current) setQuestion(box.current.value)
  }, [])
  // 떠났다가 돌아온 사람의 질문은 화면이 뜬 다음에 온다(useTable 의 RESTORE).
  useLayoutEffect(() => {
    if (state.question) setQuestion((typed) => typed || state.question)
  }, [state.question])

  const room = useRef<HTMLDivElement>(null)
  usePileBox(room, (box) => pile.start(box, size ? isBeside(size) : false), size)

  // 글쇠로 예시를 고르면 예시 단추가 사라진다. 초점을 이어받을 곳은 시작 단추다.
  const go = useRef<HTMLButtonElement>(null)
  const byKey = useRef(false)
  useEffect(() => {
    if (!ready || !byKey.current) return
    byKey.current = false
    go.current?.focus()
  }, [ready])

  const start = () => {
    const text = whole.current ?? question
    stop()
    send({ type: 'ASK', question: text, uiLang: lang })
  }
  return (
    <form
      className={scene.scene}
      onSubmit={(e) => {
        e.preventDefault()
        start()
      }}
    >
      <div ref={room} className={scene.hero} aria-hidden="true" />
      <h1 className={styles.ask} tabIndex={-1} data-focus>
        {say(ASK, lang)}
      </h1>
      <textarea
        ref={box}
        aria-label={say(LABEL, lang)}
        placeholder={say(HINT, lang)}
        maxLength={LIMITS.question}
        rows={2}
        enterKeyHint="go"
        value={question}
        onChange={(e) => {
          stop()
          setQuestion(e.target.value)
        }}
        onKeyDown={(e) => {
          // 한글을 조합하는 중의 Enter 는 글자를 맺는 것이지 보내는 것이 아니다.
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
          e.preventDefault()
          if (ready) start()
        }}
        className={styles.box}
      />
      <div className={styles.slot}>
        {ready ? (
          <>
            <Button ref={go} type="submit" wide>
              {say(START, lang)}
            </Button>
            <p className={styles.fine}>{say(costLine(state.count), lang)}</p>
          </>
        ) : (
          <div role="group" aria-label={say(EXAMPLES, lang)} className={styles.chips}>
            {CHIPS.map(({ chip, question: example }) => (
              <Press
                key={chip.en}
                className={styles.chip}
                onClick={(e) => {
                  byKey.current = e.detail === 0
                  type(say(example, lang))
                }}
              >
                {say(chip, lang)}
              </Press>
            ))}
          </div>
        )}
      </div>
      <Link href="/tarot/daily" prefetch={false} className={styles.today}>
        <span className={styles.thumb}>
          <InkBack width={34} />
        </span>
        <span className={styles.words}>
          <b>{say(DAILY, lang)}</b>
          {say(DAILY_HOW, lang)}
        </span>
        <Arrow />
      </Link>
    </form>
  )
}
