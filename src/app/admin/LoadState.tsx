'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { askAdmin, UNREADABLE_ANSWER } from './adminErrorMessages'
import { useLatestRequest } from './useLatestRequest'

/**
 * 관리 화면이 내용을 불러올 때 쓰는 공통 부품 — 세 가지 모습과 불러오는 방법.
 *
 *   불러오는 중  <LoadingBox />
 *   비어 있음    <EmptyBox>아직 매출이 없어요.</EmptyBox>
 *   실패         <FailedBox what="매출을" reason={error} onRetry={reload} />
 *
 * 실패를 "비어 있음"처럼 보이게 하지 않는 것이 이 파일의 목적이다. 새 화면도 이 셋을
 * 그대로 쓴다. 글자 16px, 누르는 곳 44px.
 */

const BOX = 'rounded-2xl border border-stone-200 bg-white p-10 text-center text-base'

export function LoadingBox({ children = '불러오는 중…' }: { children?: ReactNode }) {
  return (
    <div role="status" className={`${BOX} text-stone-500`}>
      {children}
    </div>
  )
}

/** 서버가 잘 답했는데 보여 줄 것이 없을 때. 무엇이 없는지 한 문장으로 말한다. */
export function EmptyBox({ children }: { children: ReactNode }) {
  return <div className={`${BOX} leading-relaxed text-stone-600`}>{children}</div>
}

export function FailedBox({
  what,
  reason,
  onRetry,
  retrying = false,
  hasOlder = false,
}: {
  /** 무엇을 — 조사까지. 예: '방문 기록을' */
  what?: string
  /** 왜, 그리고 무엇을 하면 되는지(adminErrorMessages 의 말). */
  reason?: string | null
  onRetry: () => void
  retrying?: boolean
  /** 아래에 전에 불러온 내용이 그대로 남아 있는지. */
  hasOlder?: boolean
}) {
  return (
    <div
      role="alert"
      className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-base leading-relaxed text-rose-800"
    >
      <p className="font-semibold">{what ? `${what} ` : ''}불러오지 못했어요.</p>
      {reason && <p className="mt-1">{reason}</p>}
      {hasOlder && <p className="mt-1">아래는 조금 전에 불러온 내용이에요.</p>}
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="mt-3 min-h-[44px] rounded-full border border-rose-300 bg-white px-5 text-base font-medium text-rose-800 transition hover:bg-rose-100 disabled:opacity-60"
      >
        {retrying ? '다시 불러오는 중…' : '다시 불러오기'}
      </button>
    </div>
  )
}

export interface AdminLoad<T> {
  /**
   * 마지막으로 받은 내용. 기간을 바꿔 새로 부르는 동안에는 앞 내용이 남아 있고(`stale`), 그
   * 요청이 실패하면 null 이다 — 앞 기간의 숫자가 새 기간 제목 아래 남지 않게.
   */
  data: T | null
  /** data 가 아직 앞 주소의 것이다(날짜·기간을 막 바꿨다). */
  stale: boolean
  /** 마지막으로 잘 받은 답. 다른 날짜의 것일 수 있어, 날짜와 상관없는 것(날짜 단추 등)에만 쓴다. */
  last: T | null
  loading: boolean
  /** 실패했을 때 화면에 보여 줄 말. 다시 부르는 동안에도 남아 있다. */
  error: string | null
  /** 지금 고른 주소를 다시 부른다. */
  reload: () => void
  /** 저장이 끝난 뒤, 바뀐 것만 화면에 넣는다. */
  update: (change: (data: T) => T) => void
}

/**
 * 주소 하나를 읽는다. 주소가 바뀌면 다시 읽고, 늦게 온 앞 답은 버린다.
 *
 * `looksRight` 는 답에 꼭 있어야 하는 것이 있는지 본다. 없으면 실패로 다룬다 — 이상한 답을
 * "아무것도 없어요"로 보여 주지 않게.
 */
export function useAdminLoad<T>(
  url: string,
  looksRight?: (data: Partial<T>) => boolean
): AdminLoad<T> {
  const beginRequest = useLatestRequest()
  const [state, setState] = useState<{
    last: T | null
    lastUrl: string | null
    error: string | null
    errorUrl: string | null
    loading: boolean
  }>({ last: null, lastUrl: null, error: null, errorUrl: null, loading: true })

  const looksRightRef = useRef(looksRight)
  const waitingRef = useRef(false)

  const load = useCallback(async () => {
    const req = beginRequest()
    waitingRef.current = true
    setState((s) => ({ ...s, loading: true }))
    const answer = await askAdmin<T>(url, { cache: 'no-store', signal: req.signal })
    if (!req.isLatest() || req.signal.aborted) return
    waitingRef.current = false
    if (answer.ok && (looksRightRef.current?.(answer.data as Partial<T>) ?? true)) {
      setState({ last: answer.data, lastUrl: url, error: null, errorUrl: null, loading: false })
    } else {
      const error = answer.ok ? UNREADABLE_ANSWER : answer.message
      setState((s) => ({ ...s, error, errorUrl: url, loading: false }))
    }
  }, [url, beginRequest])

  // 단추가 오래 걸리는 일을 마치고 부를 때도, 그 사이 바뀐 주소를 읽게 한다.
  const loadRef = useRef(load)
  useEffect(() => {
    looksRightRef.current = looksRight
  }, [looksRight])
  useEffect(() => {
    loadRef.current = load
    void load()
  }, [load])

  const reload = useCallback(() => void loadRef.current(), [])
  const update = useCallback((change: (data: T) => T) => {
    setState((s) => (s.last === null ? s : { ...s, last: change(s.last) }))
    // 아직 오지 않은 답은 저장하기 전의 것일 수 있다 — 버리고 다시 부른다.
    if (waitingRef.current) void loadRef.current()
  }, [])

  const mine = state.lastUrl === url
  const error = state.errorUrl === url ? state.error : null
  return {
    data: mine || error === null ? state.last : null,
    stale: !mine && error === null && state.last !== null,
    last: state.last,
    loading: state.loading,
    error,
    reload,
    update,
  }
}
