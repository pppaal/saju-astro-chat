'use client'

// 테이블의 상태와 서버 사이를 잇는 곳. 순서와 규칙은 tableReducer 에, 요청 모양은 client.ts 에 있고
// 여기는 "이 상태면 이 요청을 한 번" 만 안다. 한 번이라는 것은 started 가 지킨다 — 개발 모드의
// 두 번 실행이나 다시 그리기로 같은 리딩을 두 번 청하면 크레딧이 두 번 쓰일 수 있다.

import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { TableApi } from '@/lib/tarot/table/api'
import {
  closingFor,
  initialTable,
  notQuiteFor,
  tableReducer,
  type TableEvent,
  type TableState,
} from '@/lib/tarot/table/machine'
import { recallTable, rememberTable } from '@/lib/tarot/table/resume'
import type { TableLang } from '@/lib/tarot/table/types'

export interface UseTableInput {
  readonly api: TableApi
  readonly lang: TableLang
  readonly signedIn: boolean
}

export interface UseTable {
  readonly state: TableState
  readonly send: (event: TableEvent) => void
  readonly turnNext: () => void
  readonly tryAgain: () => void
}

function newId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `t-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/** 처음 부를 때만 true. */
function once(started: Set<string>, key: string): boolean {
  if (started.has(key)) return false
  started.add(key)
  return true
}

export function useTable({ api, lang, signedIn }: UseTableInput): UseTable {
  const [state, send] = useReducer(tableReducer, initialTable)
  const [ready, setReady] = useState(false)
  const started = useRef(new Set<string>())
  /** 이어 하기로 되살린 리딩 — 새로 청하기 전에 다 쓴 것이 있는지부터 본다. */
  const resumedTurn = useRef<string | null>(null)

  useEffect(() => {
    const back = recallTable()
    if (back) {
      resumedTurn.current = back.turnId
      send({ type: 'RESTORE', state: back })
    }
    setReady(true)
  }, [])

  // 글자가 오는 동안에는 남겨 둘 것이 바뀌지 않는다 — 조각마다 저장소에 쓰지 않는다.
  const typing = state.reading.typing !== null
  useEffect(() => {
    if (ready && !typing) rememberTable(state)
  }, [ready, typing, state])

  // 서버는 로그인이 풀렸다는데(401) 화면은 아직 모를 수 있다. 그대로 다시 뽑으러 가면 끝없이 돈다.
  const refused = useRef(false)
  useEffect(() => {
    if (!signedIn) refused.current = false
    else if (state.step === 'signIn' && !refused.current) send({ type: 'SIGNED_IN' })
  }, [state.step, signedIn])

  // 카드 뽑기 — 값은 아직 쓰이지 않는다.
  const dealing = state.step === 'deal' && !state.dealProblem
  const { question, count } = state
  const dealRun = useRef(0)
  useEffect(() => {
    if (!dealing) return
    const run = ++dealRun.current
    void api.deal({ question, count }).then((result) => {
      if (run !== dealRun.current) return
      refused.current = !result.ok && result.problem === 'signIn'
      send(
        result.ok
          ? { type: 'DEALT', cards: result.cards, drawKey: result.drawKey }
          : { type: 'DEAL_FAILED', problem: result.problem }
      )
    })
  }, [api, dealing, question, count])

  // 리딩 — turnId 하나에 요청 하나.
  const { turnId, drawKey, drawn, told } = state
  const asked = state.reading.status === 'asked'
  const latestTurn = useRef(turnId)
  useEffect(() => {
    latestTurn.current = turnId
    return () => {
      latestTurn.current = null
    }
  }, [turnId])
  useEffect(() => {
    if (!asked || !turnId || !drawKey || !drawn || !once(started.current, `read:${turnId}`)) return
    const mine = (event: TableEvent) => {
      if (latestTurn.current === turnId) send(event)
    }
    const run = async () => {
      if (resumedTurn.current === turnId) {
        const reading = await api.recover(turnId, count)
        // 기다리는 동안 자리를 떴으면 더 청하지 않는다 — 크레딧이 쓰일 수 있는 요청이다.
        if (latestTurn.current !== turnId) return
        if (reading) return send({ type: 'STREAM', event: { type: 'done', reading } })
      }
      const result = await api.read(
        { turnId, drawKey, question, told, count, cards: drawn, uiLang: lang },
        {
          event: (event) => mine({ type: 'STREAM', event }),
          readingId: (readingId) => mine({ type: 'READING_ID', readingId }),
        }
      )
      if (result.kind === 'failed') {
        mine({ type: 'READING_FAILED', refund: result.refund, problem: result.problem })
      }
      if (result.kind === 'care') {
        mine({ type: 'READING_FAILED', refund: 'notCharged', problem: 'error' })
        mine({ type: 'CARE' })
      }
    }
    void run()
  }, [api, asked, turnId, drawKey, drawn, told, question, count, lang])

  // 다 읽을 수 있게 되면 예전처럼 저절로 저장된다. 그 뒤에 "Not quite" 를 누르면 같은 줄을 한 번 더 고친다.
  const { status, answer } = state.reading
  useEffect(() => {
    if (status !== 'done' || !answer || !drawn || !turnId) return
    if (!once(started.current, `save:${turnId}:${state.check === 'no'}`)) return
    const cards = state.reading.cards.flatMap((c) => (c ? [c] : []))
    void api
      .save({
        readingId: state.readingId,
        question,
        count,
        cards: drawn,
        reading: { cards, answer, degraded: false },
        closing: closingFor(state),
        uiLang: lang,
      })
      .then((readingId) => {
        if (readingId && latestTurn.current === turnId) send({ type: 'READING_ID', readingId })
      })
  }, [api, status, answer, drawn, turnId, question, count, lang, state])

  // 리더의 질문에 답하기.
  const last = state.replies.at(-1)
  const sending = last?.status === 'sending' ? last.said : null
  const lostReply = useRef<{ said: string; key: string } | null>(null)
  useEffect(() => {
    if (!sending || !answer || !drawn || !turnId) return
    const before = state.replies.filter((r) => r.status === 'done')
    const place = `reply:${turnId}:${before.length}`
    if (!once(started.current, place)) return
    // 답을 아예 못 받은 말을 그대로 다시 보내면 같은 key — 두 번 쓰이지 않는다. 그 밖에는 언제나 새 key.
    const key = lostReply.current?.said === sending ? lostReply.current.key : newId()
    const texts = state.reading.cards.map((card, i) =>
      [card?.interpretation, i === 0 && notQuiteFor(state)].filter(Boolean).join('\n\n')
    )
    void api
      .reply(
        {
          readingId: state.readingId,
          question,
          told,
          count,
          cards: drawn,
          seats: state.seats,
          texts,
          answer,
          closing: closingFor(state),
          before,
          said: sending,
          uiLang: lang,
        },
        key
      )
      .then((result) => {
        started.current.delete(place)
        lostReply.current = result.kind === 'failed' && result.lost ? { said: sending, key } : null
        if (latestTurn.current !== turnId) return
        if (result.kind === 'done') return send({ type: 'REPLY_DONE', answer: result.answer })
        const refund = result.kind === 'care' ? 'notCharged' : result.refund
        send({ type: 'REPLY_FAILED', refund })
        if (result.kind === 'care') send({ type: 'CARE' })
      })
  }, [api, sending, answer, drawn, turnId, question, told, count, lang, state])

  const turnNext = useCallback(() => send({ type: 'TURN', turnId: newId() }), [])
  const tryAgain = useCallback(() => send({ type: 'TRY_AGAIN', turnId: newId() }), [])
  return { state, send, turnNext, tryAgain }
}
