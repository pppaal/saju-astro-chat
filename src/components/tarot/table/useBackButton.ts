'use client'

// 휴대폰의 뒤로 단추. 상 안에서 한 단계 나아갈 때마다 같은 주소로 방문 기록을 하나씩 남겨, 뒤로를 누르면
// 타로를 떠나지 않고 한 단계 뒤로 간다. 돌아갈 단계가 없으면(첫 화면, 값을 낸 첫 카드) 앞의 페이지로 간다.
//
// 기록은 손님이 눌러서 나아갈 때만 남긴다. 뒤로를 누른 자리에서 새로 남기면 브라우저가 그 기록을 건너뛰어
// 두 번째 뒤로에 타로를 떠난다. 앞으로 단추는 화면을 바꾸지 않는다 — 이미 쓴 크레딧의 요청이 다시 나가지 않게.

import { useEffect, useLayoutEffect, useRef } from 'react'
import { backEvent, type TableEvent, type TableState } from '@/lib/tarot/table/machine'

/** 방문 기록에 적는 자리 번호. 상에 처음 앉은 기록에는 없다(0). */
const PLACE = 'tarotTablePlace'
/** 떠나려 했는데 앞의 페이지가 없으면(새 탭으로 연 사람) 첫 기록으로 간다. 다음 뒤로는 브라우저의 것이다. */
const STILL_HERE_MS = 500

const placeOf = (entry: unknown): number => {
  const place = (entry as Record<string, unknown> | null)?.[PLACE]
  return typeof place === 'number' && place > 0 ? place : 0
}

/** 열려 있는 종이(메뉴 · 장수 · 그림)들의 닫기. 맨 위가 마지막. */
const open: Array<() => void> = []

/** 열려 있는 동안 뒤로 단추가 이 종이만 닫는다. */
export function useBackCloses(onClose: () => void): void {
  useEffect(() => {
    open.push(onClose)
    return () => {
      const at = open.lastIndexOf(onClose)
      if (at >= 0) open.splice(at, 1)
    }
  }, [onClose])
}

export function useBackButton(
  state: TableState,
  send: (event: TableEvent) => void,
  /** 하던 자리를 되살렸는지 다 봤다. 그 전의 변화는 손님이 한 것이 아니다. */
  ready: boolean
): void {
  const now = useRef(state)
  const here = useRef(0)
  const byBack = useRef(false)
  // 화면에 나온 단계와 여기 적힌 단계가 늘 같아야 한다. 늦게 적으면 뒤로를 빨리 두 번 누를 때 한 번이 사라진다.
  useLayoutEffect(() => {
    now.current = state
  }, [state])

  useEffect(() => {
    here.current = placeOf(window.history.state)
    const page = window.location.pathname
    let leaving: ReturnType<typeof setTimeout> | undefined
    const moved = (event: PopStateEvent) => {
      // 다른 페이지로 가는 중이다.
      if (window.location.pathname !== page) return clearTimeout(leaving)
      const before = here.current
      here.current = placeOf(event.state)
      if (here.current >= before || leaving !== undefined) {
        clearTimeout(leaving)
        leaving = undefined
        return
      }
      const close = open.at(-1)
      if (close) {
        close()
        window.history.forward()
        return
      }
      const step = backEvent(now.current)
      if (step) {
        byBack.current = true
        send(step)
        return
      }
      const first = here.current
      window.history.go(-(first + 1))
      if (first === 0) return
      leaving = setTimeout(() => window.history.go(-first), STILL_HERE_MS)
    }
    // 떠났다가 얼려 둔 페이지 그대로 돌아올 수 있다(사파리, 크롬).
    const left = () => clearTimeout(leaving)
    const returned = () => {
      leaving = undefined
      here.current = placeOf(window.history.state)
    }
    window.addEventListener('popstate', moved)
    window.addEventListener('pagehide', left)
    window.addEventListener('pageshow', returned)
    return () => {
      clearTimeout(leaving)
      window.removeEventListener('popstate', moved)
      window.removeEventListener('pagehide', left)
      window.removeEventListener('pageshow', returned)
    }
  }, [send])

  const place = `${state.step}:${state.at}`
  const shown = useRef<string | null>(null)
  const canGoBack = backEvent(state) !== null
  useLayoutEffect(() => {
    if (!ready || shown.current === place) return
    const first = shown.current === null
    shown.current = place
    if (first) return
    if (byBack.current) {
      byBack.current = false
      return
    }
    if (!canGoBack) return
    // Next 가 적어 둔 것을 그대로 옮긴다. 없으면 뒤로에서 페이지를 통째로 다시 연다.
    window.history.pushState({ ...window.history.state, [PLACE]: ++here.current }, '')
  }, [ready, place, canGoBack])
}
