'use client'

// 리더가 되묻는 질문과 손님의 답. 답을 보내면 1크레딧이 쓰이고, 그 값은 단추에 적혀 있다.
// 보내지 못했으면 적은 글을 상자에 돌려놓고, 크레딧이 어떻게 됐는지부터 말한다.

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { paragraphsOf, piecesWithCardNames } from '@/lib/tarot/table/looks'
import type { ReplyTurn, TableState } from '@/lib/tarot/table/machine'
import {
  LIMITS,
  say,
  type DrawnCard,
  type Pair,
  type TableAnswer,
  type TableLang,
} from '@/lib/tarot/table/types'
import styles from './AskBox.module.css'
import { CardCrop } from './CardCrop'
import { GetCredits } from './GetCredits'
import { SendPress } from './Press'
import type { ScreenProps } from './props'
import { ReaderWords } from './ReaderWords'
import { ToSignIn } from './ToSignIn'
import { useArrival } from './useArrival'
import { Waiting } from './Waiting'
import { BUSY_LINE, creditsWord, failedLine, NO_CREDITS } from './words'

const COST = CREDIT_COSTS.tarotFollowup

const TELL_ME: Pair = { en: 'Now you tell me something.', ko: '이제 제가 여쭤볼게요.' }
const YOUR_ANSWER: Pair = { en: 'Your answer', ko: '내 답' }
const IN_YOUR_WORDS: Pair = { en: 'Say it your way', ko: '편하게 적어 주세요' }
const SAY_MORE: Pair = { en: 'Say something back', ko: '더 하고 싶은 말' }
const SEND: Pair = { en: 'Send', ko: '보내기' }
const COST_LINE: Pair = {
  en: `Reading on is free. Sending me an answer uses ${creditsWord(COST).en}.`,
  ko: `읽는 건 무료예요. 답을 보내면 ${creditsWord(COST).ko}이 쓰여요.`,
}
const LOOKING_AGAIN: Pair = { en: 'Let me look at that again.', ko: '다시 한번 볼게요.' }
const GOES_ALONG: Pair = {
  en: 'Keep the page and this part goes on it too.',
  ko: '이 페이지를 간직하면 이 이야기도 함께 남아요.',
}

const OUT: Pair = {
  en: `${NO_CREDITS.en} Nothing was used, and what you wrote is still here.`,
  ko: `${NO_CREDITS.ko} 쓰인 크레딧은 없고, 적은 글은 그대로 있어요.`,
}
const SIGNED_OUT: Pair = {
  en: 'You’ve been signed out. Nothing was used. Sign in again to send it.',
  ko: '로그인이 풀렸어요. 쓰인 크레딧은 없어요. 다시 로그인하고 보내 주세요.',
}

/** 서버의 답을 못 받았다. 같은 말은 같은 요청이라(replyKey) 크레딧이 두 번 쓰이지 않는다. */
const LINE_DROPPED: Pair = {
  en: 'The line dropped before my answer got here. Send the same words again. If a credit was used, it won’t be used twice.',
  ko: '제 답이 닿기 전에 연결이 끊겼어요. 같은 말을 그대로 다시 보내 주세요. 크레딧이 이미 쓰였어도 두 번 쓰이지는 않아요.',
}

function troubleLine({ problem, refund, lost }: ReplyTurn): Pair {
  if (problem === 'credits') return OUT
  if (problem === 'signIn') return SIGNED_OUT
  if (problem === 'busy') return BUSY_LINE
  return lost ? LINE_DROPPED : failedLine(refund, COST)
}

/** 보내지 못한 답. 도움 안내로 간 것(problem 이 null)은 말하지 않는다. */
function Trouble({ reply, lang }: { reply: ReplyTurn; lang: TableLang }) {
  if (!reply.problem) return null
  return (
    <div className={styles.trouble} role="alert">
      <p>{say(troubleLine(reply), lang)}</p>
      {reply.problem === 'credits' && <GetCredits lang={lang} cost={COST} />}
      {reply.problem === 'signIn' && <ToSignIn lang={lang} />}
    </div>
  )
}

interface AnsweredProps {
  readonly state: TableState
  readonly drawn: readonly DrawnCard[]
  readonly text: string
  readonly lang: TableLang
  /** 방금 온 답이면 말이 하나씩 나온다. */
  readonly arrive: boolean
}

/** 리더의 답. 카드 이름이 나오면 그 카드에서 지금 말하는 자리(없으면 아까 짚었던 자리)를 옆에 보여 준다. */
function Answered({ state, drawn, text, lang, arrive }: AnsweredProps) {
  const parts = useMemo(
    () => paragraphsOf(text).map((paragraph) => ({ pieces: [{ text: paragraph }] })),
    [text]
  )
  const arrival = useArrival({ parts, arrive })
  const named = piecesWithCardNames(
    text,
    drawn.map(({ card }) => card)
  ).find(({ card }) => card !== undefined)?.card
  const spot = named === undefined ? undefined : state.reading.cards[named]?.looks[0]?.spot
  return (
    <div className={styles.answered} lang={state.readerLang} aria-live="polite">
      {named !== undefined && spot && (
        <CardCrop drawn={drawn[named]} spot={spot} said={text} lang={lang} />
      )}
      <ReaderWords parts={parts} {...arrival} />
    </div>
  )
}

interface FormProps extends Pick<ScreenProps, 'send' | 'lang'> {
  /** 보내지 못한 글이나 적다 만 글. */
  readonly unsent: string
  readonly again: boolean
}

function Form({ send, lang, unsent, again }: FormProps) {
  const [said, setSaid] = useState(unsent)
  const field = useRef<HTMLTextAreaElement>(null)
  const nothing = said.trim() === ''

  // 글이 길어지면 상자도 길어진다.
  useEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [said])

  // 적다 만 글도 이 자리와 함께 남는다(resume.ts). 글자마다가 아니라 손을 멈추거나 상자를 떠날 때.
  const remember = useCallback(() => {
    if (said !== unsent) send({ type: 'DRAFT', text: said })
  }, [send, said, unsent])
  useEffect(() => {
    const timer = window.setTimeout(remember, 300)
    return () => window.clearTimeout(timer)
  }, [remember])
  // 마지막 글자를 치자마자 새로고침하거나 다른 앱으로 가도 남는다.
  useEffect(() => {
    const leaving = () => flushSync(remember)
    window.addEventListener('pagehide', leaving)
    return () => window.removeEventListener('pagehide', leaving)
  }, [remember])

  const submit = () => {
    if (!nothing) send({ type: 'REPLY', text: said })
  }
  const onKeyDown = (e: KeyboardEvent) => {
    // 한글은 조합이 끝나기 전의 Enter 가 글자를 맺는 Enter 다. 그때 보내면 크레딧이 쓰인다.
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    e.preventDefault()
    submit()
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <div className={styles.box}>
        <textarea
          ref={field}
          rows={1}
          enterKeyHint="send"
          maxLength={LIMITS.reply}
          value={said}
          aria-label={say(again ? SAY_MORE : YOUR_ANSWER, lang)}
          placeholder={say(again ? SAY_MORE : IN_YOUR_WORDS, lang)}
          onChange={(e) => setSaid(e.target.value)}
          onBlur={remember}
          onKeyDown={onKeyDown}
        />
      </div>
      <div className={styles.sending}>
        <p className={styles.cost}>{say(COST_LINE, lang)}</p>
        <SendPress disabled={nothing}>
          {say(SEND, lang)} <small>{say(creditsWord(COST), lang)}</small>
        </SendPress>
      </div>
    </form>
  )
}

export interface AskBoxProps extends Pick<ScreenProps, 'state' | 'send' | 'lang' | 'calm'> {
  readonly answer: TableAnswer
  readonly drawn: readonly DrawnCard[]
}

export function AskBox({ state, send, lang, calm, answer, drawn }: AskBoxProps) {
  const { replies, readerLang } = state
  const root = useRef<HTMLDivElement>(null)
  const sending = replies.some((r) => r.status === 'sending')
  const failed = replies.find((r) => r.status === 'failed')
  const done = replies.filter((r) => r.status === 'done')
  // 이 화면에 있는 동안 받은 답만 하나씩 나온다. 다시 돌아와서 보면 바로 다 보인다.
  const [before] = useState(done.length)

  // 보낸 말이 화면 위쪽에 오게 하고, 사라진 단추 대신 여기로 초점을 옮긴다.
  useEffect(() => {
    if (!sending) return
    root.current?.focus({ preventScroll: true })
    root.current?.scrollIntoView?.({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
  }, [sending, calm])

  return (
    <div ref={root} className={styles.asks} tabIndex={-1}>
      <p className={styles.label}>{say(TELL_ME, lang)}</p>
      <h2 lang={readerLang}>{answer.ask}</h2>
      {replies.map((r, i) =>
        r.status === 'failed' ? null : (
          <div key={i}>
            <p className={styles.mine} lang={readerLang}>
              {r.said}
            </p>
            {r.status === 'sending' ? (
              <Waiting lang={lang} title={LOOKING_AGAIN} small />
            ) : (
              <Answered
                state={state}
                drawn={drawn}
                text={r.answer}
                lang={lang}
                arrive={i >= before && !calm}
              />
            )}
          </div>
        )
      )}
      {done.length > 0 && !sending && <p className={styles.fine}>{say(GOES_ALONG, lang)}</p>}
      {failed && <Trouble reply={failed} lang={lang} />}
      {!sending && (
        <Form
          key={replies.length}
          send={send}
          lang={lang}
          unsent={state.draft ?? (failed?.problem ? failed.said : '')}
          again={done.length > 0}
        />
      )}
    </div>
  )
}
