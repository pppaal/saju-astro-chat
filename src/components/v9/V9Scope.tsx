import type { ReactNode } from 'react'
import tokens from '@/styles/v9/tokens.module.css'
import s from './V9Scope.module.css'

/**
 * v9 토큰 범위 — 포털(document.body 로 그리는 시트 · 모달)과 아직 navy 인 화면 안의 v9 부품용.
 *
 * - tokens.root(--paper · --ink · --sans …)를 단 `display: contents` 상자 — 자기 상자를 만들지 않아
 *   배치에 끼지 않고, 변수 · 글자색 · 글꼴만 자식에게 물려준다(tokens.root 의 배경 · min-height 는
 *   상자가 없으니 그려지지 않는다).
 * - 글꼴 변수(--font-v9-*)는 루트 layout 의 <body> 에 있다 — next/font 정의(src/app/fonts/v9.ts)가
 *   server-only 라 클라이언트 부품이 클래스를 직접 달 수 없어서. 그래서 이 컴포넌트는 서버 ·
 *   클라이언트 어디서나 쓸 수 있다(훅 없음).
 * - data-surface 를 달지 않는다: globals.css 의 html:has([data-surface='paper']) 가 html · body 배경을
 *   종이색으로 바꾸므로, navy 화면에 시트 하나 띄웠다고 페이지 뒤 배경이 바뀌면 안 된다. 표지는
 *   data-v9-scope 뿐.
 */
export default function V9Scope({ children }: { children: ReactNode }) {
  return (
    <div className={`${tokens.root} ${s.scope}`} data-v9-scope="">
      {children}
    </div>
  )
}
