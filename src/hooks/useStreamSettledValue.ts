'use client'

import { useEffect, useState } from 'react'

// 스트리밍 SSR 의 '공개 대기' 경계가 남아 있는 동안 루트 provider 의 컨텍스트 값을 바꾸지 않는다.
//
// 왜(D27): loading.tsx 는 page 를 <Suspense> 경계로 감싼다. React 19.2+ Fizz 는 도착한 page
// HTML 을 숨은 컨테이너(<div hidden id="S:n">)에 두고, 경계 표지 주석을 '$~'(공개 대기)로 바꾼 뒤
// 다음 프레임이나 스로틀(직전 공개 후 ≤300ms) 뒤에 한꺼번에 옮겨 붙인다($RV). 첫 프레임은
// 렌더를 막는 CSS 가 다 올 때까지 오지 않으므로, 그 사이 JS 가 먼저 하이드레이션을 끝내는 일이
// 흔하다. 이때 경계 위 provider 의 값이 바뀌면(I18n 사전 로드 · 세션 조회 · 저장된 동의 복원)
// React 는 아직 공개되지 않은 경계를 하이드레이트하지 못하고 클라이언트에서 새로 그린다
// (react-dom: pending 상태의 dehydrated 경계 + 컨텍스트 변경 → retrySuspenseComponentWithoutHydrating).
// 숨은 서버 사본은 공개 시점까지 남으므로 그동안 같은 id · data-testid · <header> · <main> 이 둘이 된다
// (buy-pack-*, #home-headline, faq-question-*).
//
// 공개가 끝난 뒤에 값을 바꾸면 React 는 서버 HTML 을 그대로 하이드레이트한다. 공개 대기가 없으면
// (대부분의 로드 · 클라이언트 내비게이션 · 테스트 환경) 바로 적용되므로 평소 동작은 같다.
// '$~' 는 React 의 내부 표지다 — 형식이 바뀌면 이 대기는 아무 일도 하지 않고 예전 동작으로 돌아간다.

/**
 * React Fizz 가 '내용은 도착했고 공개만 남은' 경계 앞 주석에 쓰는 표지.
 * e2e(accessibility.spec 의 Tab 테스트)도 '화면이 다 공개됐나'를 이 값으로 본다 — 한 곳에서만 고친다.
 */
export const QUEUED_REVEAL_MARKER = '$~'

/**
 * 공개 대기가 끝나지 않아도 이 시간이 지나면 값을 적용한다. React 의 공개 스로틀은 최대 2.3초
 * 근처까지 미뤄질 수 있어(첫 로드 2.0–2.3초 구간) 그보다 길게 잡는다.
 */
const MAX_HOLD_MS = 3000

/** 문서에 공개 대기('$~') 중인 스트리밍 경계가 있는가. */
export function hasQueuedStreamReveal(doc: Document): boolean {
  const body = doc.body
  if (!body) return false
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_COMMENT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if ((node as Comment).data === QUEUED_REVEAL_MARKER) return true
  }
  return false
}

/**
 * 공개 대기 중인 스트리밍 경계가 모두 공개되면(또는 maxHoldMs 가 지나면) run 을 한 번 부른다.
 * 대기가 없으면 즉시 부른다. 반환값은 아직 부르지 않았을 때 취소한다.
 */
export function whenStreamRevealsSettle(
  run: () => void,
  maxHoldMs: number = MAX_HOLD_MS
): () => void {
  if (typeof document === 'undefined' || !hasQueuedStreamReveal(document)) {
    run()
    return () => {}
  }
  let done = false
  const stop = () => {
    done = true
    observer.disconnect()
    clearTimeout(timer)
  }
  const finish = () => {
    if (done) return
    stop()
    run()
  }
  // $RV 는 표지를 '$' 로 바꾸고(characterData) 숨은 컨테이너의 노드를 옮긴다(childList).
  const observer = new MutationObserver(() => {
    if (!hasQueuedStreamReveal(document)) finish()
  })
  observer.observe(document.body, { subtree: true, childList: true, characterData: true })
  const timer = setTimeout(finish, maxHoldMs)
  return () => {
    if (!done) stop()
  }
}

/**
 * provider 가 내려보낼 값 — 바뀐 값을 스트리밍 공개 대기가 끝난 뒤에만 넘긴다.
 * 첫 렌더(SSR · 하이드레이션)는 받은 값을 그대로 쓰므로 서버 HTML 과 같다.
 */
export function useStreamSettledValue<T>(value: T): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    if (Object.is(settled, value)) return
    return whenStreamRevealsSettle(() => setSettled(() => value))
  }, [value, settled])
  return settled
}
