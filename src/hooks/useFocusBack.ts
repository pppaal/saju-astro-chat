'use client'

import { useEffect, useRef } from 'react'

/** 손가락으로 쓰는 화면에서 글 상자에 포커스를 주면 화면 자판이 저절로 올라온다. */
function opensKeyboard(element: HTMLElement): boolean {
  return (
    element.matches('input, textarea, select') &&
    window.matchMedia?.('(pointer: coarse)').matches === true
  )
}

/**
 * 창이 닫히면 창을 부른 단추나 글 상자로 포커스를 돌려준다.
 *
 * 요청을 보낸 단추는 답이 올 때까지 꺼져 있어(disabled) 창이 열리기 전에 이미 포커스를 잃는다. 창의 포커스
 * 훅(useFocusTrap)이 기억하는 것은 그때 <body> 뿐이라, 키보드로 쓰는 사람은 페이지 맨 위에서 다시 시작해야
 * 했다. 그래서 창이 닫혀 있는 동안 마지막으로 포커스가 있던 곳을 기억해 둔다. 포커스가 이미 페이지로
 * 돌아갔으면 건드리지 않는다.
 */
export function useFocusBack(isOpen: boolean): void {
  const last = useRef<HTMLElement | null>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    if (isOpen) {
      wasOpen.current = true
      return
    }
    if (wasOpen.current) {
      wasOpen.current = false
      const at = document.activeElement
      const lost = !at || at === document.body || at.closest('[role="dialog"]') !== null
      if (lost && last.current && !opensKeyboard(last.current)) {
        last.current.focus({ preventScroll: true })
      }
    }
    const remember = (e: FocusEvent) => {
      if (e.target instanceof HTMLElement) last.current = e.target
    }
    document.addEventListener('focusin', remember)
    return () => document.removeEventListener('focusin', remember)
  }, [isOpen])
}
