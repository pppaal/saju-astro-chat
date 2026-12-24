import type { ReactNode } from 'react'

/** 공유 링크 화면은 맨 위에 자기 이름표(홈 링크)를 단다 — 공용 머리글은 비켜 준다(globals.css). */
export default function SharedLinkLayout({ children }: { children: ReactNode }) {
  return <div data-own-header="">{children}</div>
}
