'use client'

// 테이블의 상태와 서버 사이를 잇는 곳. 순서와 규칙은 tableReducer 에, 요청 모양은 client.ts 에 있고
// 여기는 "이 상태면 이 요청을 한 번" 만 안다. 한 번이라는 것은 started 가 지킨다 — 개발 모드의
// 두 번 실행이나 다시 그리기로 같은 리딩을 두 번 청하면 크레딧이 두 번 쓰일 수 있다.

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import type { TableApi } from '@/lib/tarot/table/api'
import {
  initialTable,
  replyKey,
  tableReducer,
  type TableEvent,
  type TableState,
} from '@/lib/tarot/table/machine'
import { recallTable, rememberTable } from '@/lib/tarot/table/resume'
import type { TableLang } from '@/lib/tarot/table/types'

export interface UseTableInput {
  readonly api: TableApi
  readonly lang: TableLang
  /** 로그인한 사람의 id. 로그인하지 않았으면 null, 세션을 아직 모르면 undefined. */
  readonly user: string | null | undefined
}

export interface UseTable {
  readonly state: TableState
  /** 남겨 둔 자리가 있는지, 있으면 누구 것인지 다 봤다. */
  readonly ready: boolean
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

export function useTable({ api, lang, user }: UseTableInput): UseTable {
  const [state, send] = useReducer(tableReducer, initialTable)
  /** 이 상이 누구의 것인가. 아직 정하지 못했으면 undefined. */
  const [owner, setOwner] = useState<string | null | undefined>(undefined)
  const started = useRef(new Set<string>())
  /** 이어 하기로 되살린 리딩 — 되찾기만 하고 새로 청하지 않는다. */
  const resumedTurn = useRef<string | null>(null)

  // 그려지기 전에 되살린다. 돌아온 사람에게 첫 화면이 비치지 않게. 남의 자리는 열지 않는다 — 카드와 질문이
  // 보이고, 그 사람의 리딩에 이 사람의 크레딧이 쓰인다.
  useLayoutEffect(() => {
    if (owner === undefined) {
      const left = recallTable()
      // 누군가의 자리다. 그 사람인지 알 때까지 기다린다.
      if (left?.user && user === undefined) return
      if (left && (!left.user || left.user === user)) {
        resumedTurn.current = left.state.turnId
        send({ type: 'RESTORE', state: left.state })
      }
      setOwner(user ?? null)
      return
    }
    if (user === undefined || user === owner) return
    // 로그인하지 않고 놓던 카드는 로그인한 사람이 이어받는다. 사람이 바뀌었으면 처음부터.
    if (owner !== null) send({ type: 'START_OVER' })
    setOwner(user)
  }, [owner, user])

  // 글자가 오는 동안에는 남겨 둘 것이 바뀌지 않는다 — 조각마다 저장소에 쓰지 않는다.
  const typing = state.reading.typing !== null
  useEffect(() => {
    if (owner !== undefined && !typing) rememberTable(state, owner)
  }, [owner, typing, state])

  // 서버는 로그인이 풀렸다는데(401) 화면은 아직 모를 수 있다. 그대로 다시 뽑으러 가면 끝없이 돈다.
  // 이것도 그려지기 전에. 로그인하고 돌아온 사람에게 로그인 칸이 다시 비치지 않게.
  const signedIn = Boolean(user)
  const refused = useRef(false)
  useLayoutEffect(() => {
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
    const at = Date.now()
    void api.deal({ question, count }).then((result) => {
      if (run !== dealRun.current) return
      refused.current = !result.ok && result.problem === 'signIn'
      send(
        result.ok
          ? { type: 'DEALT', cards: result.cards, drawKey: result.drawKey, at }
          : { type: 'DEAL_FAILED', problem: result.problem }
      )
    })
  }, [api, dealing, question, count])

  // 리딩 — turnId 하나에 요청 하나.
  const { turnId, drawKey, drawn, told, askedAt } = state
  const asked = state.reading.status === 'asked'
  const latestTurn = useRef(turnId)
  useEffect(() => {
    latestTurn.current = turnId
    return () => {
      latestTurn.current = null
    }
  }, [turnId])
  useEffect(() => {
    if (!asked || !turnId || !askedAt || !drawKey || !drawn) return
    if (!once(started.current, `read:${turnId}`)) return
    const mine = (event: TableEvent) => {
      if (latestTurn.current === turnId) send(event)
    }
    const run = async () => {
      // 다시 들어온 자리다. 없다고 새로 청하면 손님이 누르지 않은 크레딧이 쓰인다.
      if (resumedTurn.current === turnId) {
        const reading = await api.recover({ turnId, drawKey, count, askedAt })
        const done = reading && ({ type: 'done', reading } as const)
        return mine(done ? { type: 'STREAM', event: done } : { type: 'NOT_FOUND' })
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
  }, [api, asked, turnId, askedAt, drawKey, drawn, told, question, count, lang])

  // 다 읽을 수 있게 되면 예전처럼 저절로 저장된다. 안 되었으면 도장을 찍을 때 한 번만 더 해 본다.
  const { status, answer } = state.reading
  const saveAgain = state.kept !== null && state.saved === false
  useEffect(() => {
    if (status !== 'done' || !answer || !drawn || !turnId) return
    if (!once(started.current, `save:${turnId}:${saveAgain ? 'again' : 'first'}`)) return
    const cards = state.reading.cards.flatMap((c) => (c ? [c] : []))
    void api
      .save({
        readingId: state.readingId,
        question,
        count,
        cards: drawn,
        reading: { cards, answer, degraded: false },
        uiLang: lang,
      })
      .then((readingId) => {
        if (latestTurn.current === turnId) send({ type: 'SAVED', readingId })
      })
  }, [api, status, answer, drawn, turnId, question, count, lang, saveAgain, state])

  // 리더의 질문에 답하기.
  const last = state.replies.at(-1)
  const sending = last?.status === 'sending' ? last.said : null
  useEffect(() => {
    if (!sending || !answer || !drawn || !turnId) return
    const before = state.replies.filter((r) => r.status === 'done')
    const place = `reply:${turnId}:${before.length}`
    if (!once(started.current, place)) return
    const texts = state.reading.cards.map((card) => card?.interpretation ?? '')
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
          before,
          said: sending,
          uiLang: lang,
        },
        replyKey(state)
      )
      .then((result) => {
        started.current.delete(place)
        if (latestTurn.current !== turnId) return
        if (result.kind === 'done') return send({ type: 'REPLY_DONE', answer: result.answer })
        if (result.kind === 'failed') {
          const { refund, problem, lost } = result
          return send({ type: 'REPLY_FAILED', refund, problem, lost })
        }
        send({ type: 'REPLY_FAILED', refund: 'notCharged', problem: null, lost: false })
        send({ type: 'CARE' })
      })
  }, [api, sending, answer, drawn, turnId, question, told, count, lang, state])

  const turnNext = useCallback(() => {
    send({ type: 'TURN', turnId: newId(), at: Date.now() })
  }, [])
  const tryAgain = useCallback(() => {
    send({ type: 'TRY_AGAIN', turnId: newId(), at: Date.now() })
  }, [])
  return { state, ready: owner !== undefined, send, turnNext, tryAgain }
}
