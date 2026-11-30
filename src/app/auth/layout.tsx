/* ============================================================
   /auth/* — 로그인(/auth/signin) · 로그인 오류(/auth/error) 라우트 공용 layout.
   v9 종이 페이지(S2, 브리프 §3.3) — V9Root(v9 글꼴 변수 + 토큰 + data-surface="paper")로 감싼다.
   두 화면은 자기 상단 바(V9TopBar)를 그리므로 chromeRoutes 의 OWN_CHROME_ROUTES 에 정확 일치로
   올라 있다(전역 헤더 · 뒤로가기 · 푸터 · 별밭 끔). 브라우저 UI(주소창 · 상태 막대)도 종이 색.
   로그인 화면은 검색 결과에 띄울 가치가 없다(가짜 로그인 페이지 피싱 방지).
   ============================================================ */

import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import V9Root from '@/components/v9/server/V9Root'

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
}

export const viewport: Viewport = { themeColor: '#F3EFE7' }

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <V9Root>{children}</V9Root>
}
