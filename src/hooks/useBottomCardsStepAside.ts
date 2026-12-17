'use client'

import { useEffect, type RefObject } from 'react'

/**
 * 하단 고정 입력창(지금은 홈 입력창)의 textarea 에 글을 쓰는 동안 <html> 에
 * `data-composer-typing` 을 단다. 터치 화면에서는 그동안 화면 아래 안내 카드
 * (쿠키 배너 · 앱 설치 안내 — [data-bottom-card])가 잠시 비켜 선다(globals.css).
 * 안드로이드(interactive-widget=resizes-content)는 화면이 키보드 위로 줄어 카드와
 * 입력창이 남은 칸에 같이 쌓이고, 작은 폰에선 입력창이 밀려났다.
 *
 * 순수 CSS(`:has(textarea:focus)`)로 하면 안 된다: 보내기 버튼을 탭하면 mousedown
 * 에서 textarea 포커스가 빠지는 순간 카드가 다시 떠 보내기 버튼을 덮고, 브라우저가
 * mouseup 자리를 다시 재서 click 이 카드 쪽(공통 부모)으로 가 버린다 — 첫 탭이
 * 아무 일도 안 했다. 그래서 바뀌는 시점을 탭 한 번(mousedown → mouseup → click)이
 * 다 끝난 뒤로 미룬다:
 * - 숨기기: 포커스가 들어온 다음 태스크에서(탭 중간에 입력창이 내려앉지 않게).
 * - 되돌리기: 포커스가 빠지고 STEP_BACK_DELAY_MS 뒤에. 손가락(포인터)을 누르고
 *   있는 동안이면 뗀 다음부터 센다. 그 사이 다시 포커스가 오면 취소.
 */
export const COMPOSER_TYPING_ATTR = 'data-composer-typing'
export const STEP_BACK_DELAY_MS = 350

export function useBottomCardsStepAside(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el || typeof window === 'undefined') return
    const root = document.documentElement
    let timer: number | undefined
    let restorePending = false
    const pressed = new Set<number>()

    const typing = () => {
      const a = document.activeElement
      return a instanceof HTMLTextAreaElement && el.contains(a)
    }
    const schedule = (fn: () => void, ms: number) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(fn, ms)
    }
    const restoreLater = () => {
      restorePending = pressed.size > 0
      if (restorePending) {
        window.clearTimeout(timer)
        return
      }
      schedule(() => {
        if (!typing()) root.removeAttribute(COMPOSER_TYPING_ATTR)
      }, STEP_BACK_DELAY_MS)
    }

    const onFocusIn = (e: FocusEvent) => {
      if (!(e.target instanceof HTMLTextAreaElement)) return
      restorePending = false
      schedule(() => {
        if (typing()) root.setAttribute(COMPOSER_TYPING_ATTR, '')
      }, 0)
    }
    const onFocusOut = (e: FocusEvent) => {
      if (!(e.target instanceof HTMLTextAreaElement)) return
      if (e.relatedTarget instanceof HTMLTextAreaElement && el.contains(e.relatedTarget)) return
      restoreLater()
    }
    const onPointerDown = (e: PointerEvent) => {
      pressed.add(e.pointerId)
    }
    const onPointerUp = (e: PointerEvent) => {
      pressed.delete(e.pointerId)
      if (restorePending) restoreLater()
    }

    el.addEventListener('focusin', onFocusIn)
    el.addEventListener('focusout', onFocusOut)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointerup', onPointerUp, true)
    document.addEventListener('pointercancel', onPointerUp, true)
    return () => {
      el.removeEventListener('focusin', onFocusIn)
      el.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointerup', onPointerUp, true)
      document.removeEventListener('pointercancel', onPointerUp, true)
      window.clearTimeout(timer)
      root.removeAttribute(COMPOSER_TYPING_ATTR)
    }
  }, [ref])
}
