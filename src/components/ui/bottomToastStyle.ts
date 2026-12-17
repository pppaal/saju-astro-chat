import type { CSSProperties } from 'react'

/**
 * 화면 아래에 뜨는 작은 안내 카드(앱 설치 안내 · 매일 운세 알림 안내)의 위치.
 *
 * globals.css 의 모바일(≤768px) 규칙 `[role='dialog'] { position: fixed; inset: 0 }` 이
 * 이런 하단 카드까지 화면 전체로 늘려, 폰에서 흰 상자가 페이지를 통째로 가렸다
 * (예: 생일을 저장한 아이폰 Safari 재방문자는 홈 전체가 "앱으로 설치" 카드에 덮였다).
 * Tailwind 위치 클래스는 그 규칙보다 앞에 출력돼 져서, 인라인 스타일로 직접 준다.
 * (쿠키 배너는 consentBanner.module.css 의 겹친 선택자로 같은 문제를 피한다.)
 */
export const BOTTOM_TOAST_STYLE: CSSProperties = {
  top: 'auto',
  bottom: 'max(0.75rem, calc(env(safe-area-inset-bottom, 0px) + 0.375rem))',
  left: 'max(0.75rem, env(safe-area-inset-left, 0px))',
  right: 'max(0.75rem, env(safe-area-inset-right, 0px))',
  overflowY: 'visible',
}
