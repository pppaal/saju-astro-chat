'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * 모달 공통 동작 — 여러 모달이 똑같이 들고 있던 두 패턴을 묶은 것.
 *
 * 1) useModalDismiss : 열려 있는 동안 Esc 로 닫기 + body 스크롤 잠금.
 * 2) useModalTransition : 마운트/언마운트 enter·exit 애니메이션용
 *    isVisible / isAnimating 상태 관리 (CSS 클래스 토글 + exit 지연).
 */

/** The windows that are open now, the newest last. One can ask a question on top of another. */
const openWindows: Array<{ close: () => void }> = []
let releasePage: () => void = () => undefined

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') openWindows[openWindows.length - 1]?.close()
}

/**
 * iOS Safari 는 `overflow: hidden` 만으로는 scroll-chain 을 막지 못한다.
 * 그래서 position-fixed 트릭을 사용한다: 현재 scrollY 를 캡쳐해 body 를
 * 동일 위치에 고정하고, 닫힐 때 원래 스크롤 위치로 복원한다.
 */
function holdPage(): () => void {
  const scrollY = window.scrollY
  const { style } = document.body
  style.position = 'fixed'
  style.top = `-${scrollY}px`
  style.left = '0'
  style.right = '0'
  style.width = '100%'
  return () => {
    style.position = ''
    style.top = ''
    style.left = ''
    style.right = ''
    style.width = ''
    // 'instant': html 이 smooth 라 그냥 두면 맨 위에서부터 미끄러져 내려온다.
    window.scrollTo({ top: scrollY, behavior: 'instant' })
  }
}

/**
 * 열려 있는 동안 Escape 키로 닫고, body 스크롤을 잠근다. 창 위에 창이 뜨면 Escape 는 맨 위
 * 창만 닫고, 페이지는 마지막 창이 닫힐 때 풀린다. onClose 는 렌더마다 새 함수여도 된다.
 */
export function useModalDismiss(isOpen: boolean, onClose: () => void): void {
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })
  useEffect(() => {
    if (!isOpen) return
    const self = { close: () => latest.current() }
    if (openWindows.push(self) === 1) {
      document.addEventListener('keydown', onKeyDown)
      releasePage = holdPage()
    }
    return () => {
      openWindows.splice(openWindows.indexOf(self), 1)
      if (openWindows.length > 0) return
      document.removeEventListener('keydown', onKeyDown)
      releasePage()
    }
  }, [isOpen])
}

/**
 * enter/exit 트랜지션 상태. isOpen=true 면 즉시 마운트(isVisible) 후 다음
 * 프레임에 isAnimating 을 켜 CSS 전환을 트리거하고, false 가 되면 exitMs 뒤에
 * 언마운트한다. 반환값으로 렌더 가드(`if (!isVisible) return null`)와 클래스
 * 토글(`isAnimating ? styles.visible : ''`)을 한다.
 */
export function useModalTransition(
  isOpen: boolean,
  exitMs = 300
): { isVisible: boolean; isAnimating: boolean } {
  const [isVisible, setIsVisible] = useState(false)
  const [isAnimating, setIsAnimating] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setIsVisible(true)
      const raf = requestAnimationFrame(() => setIsAnimating(true))
      return () => cancelAnimationFrame(raf)
    }
    setIsAnimating(false)
    const timer = setTimeout(() => setIsVisible(false), exitMs)
    return () => clearTimeout(timer)
  }, [isOpen, exitMs])

  return { isVisible, isAnimating }
}
