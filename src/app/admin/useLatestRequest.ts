'use client'

import { useCallback, useEffect, useRef } from 'react'

export interface LatestRequest {
  /** fetch 에 넘길 signal — 다음 요청이 시작되면 abort 된다. */
  signal: AbortSignal
  /** 이 요청이 아직 가장 최근 요청인지. false 면 응답을 화면에 반영하지 않는다. */
  isLatest: () => boolean
}

/**
 * 어드민 화면에서 기간 버튼·행 클릭을 빠르게 연달아 누를 때, 늦게 도착한 이전
 * 응답이 새 응답을 덮어써 "선택한 기간과 다른 숫자"가 뜨던 경합을 막는다.
 * begin() 을 부를 때마다 이전 요청을 abort 하고, 응답 반영 전 isLatest() 로
 * 확인한다. 언마운트 시에도 진행 중 요청을 abort 한다.
 */
export function useLatestRequest(): () => LatestRequest {
  const ref = useRef<{ id: number; ctrl: AbortController | null }>({ id: 0, ctrl: null })

  useEffect(() => {
    const state = ref.current
    return () => state.ctrl?.abort()
  }, [])

  return useCallback(() => {
    ref.current.ctrl?.abort()
    const ctrl = new AbortController()
    const id = ++ref.current.id
    ref.current.ctrl = ctrl
    return { signal: ctrl.signal, isLatest: () => ref.current.id === id }
  }, [])
}

/** abort 로 끊긴 fetch 의 예외인지 — 오류 배너로 띄우지 않는다. */
export function isAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: string }).name === 'AbortError'
  )
}
