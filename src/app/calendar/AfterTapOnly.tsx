'use client'

import { use } from 'react'

/** 서버가 기다려 주는 가장 긴 시간 — 페이지가 이보다 늦거나 실패하면 대기 화면이라도 나간다. */
const HOLD_MS = 1000

const hold = () => new Promise<void>((done) => setTimeout(done, HOLD_MS))

/**
 * loading.tsx 안에 두면 그 대기 화면은 링크를 누른 사람에게만 보인다.
 *
 * Next 는 loading.tsx 로 페이지 전체를 감싼다. 그래서 주소로 바로 들어온 사람에게도 대기 화면이 먼저 나가고,
 * 진짜 첫 화면은 0.3초 넘게 뒤에 바뀐다(React 는 화면을 갈아 끼우는 일을 0.3초에 한 번으로 묶는다). 서버에서
 * 그릴 때 이 부품이 대기 화면을 붙잡아 두면, 그사이 페이지가 준비되는 순간 React 는 대기 화면을 버리고
 * 페이지만 보낸다. 기다림이 길어지지는 않는다 — 페이지는 이 부품을 기다리지 않는다.
 *
 * 링크를 누른 사람의 대기 화면은 브라우저가 그린다: 거기서는 아무것도 붙잡지 않아 바로 보인다.
 */
export default function AfterTapOnly() {
  if (typeof window === 'undefined') use(hold())
  return null
}
