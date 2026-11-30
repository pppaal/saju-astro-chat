/**
 * v9 화살표(→) — 알약 버튼 끝 · 줄 링크(lrow) 끝의 ARROW 글리프. 장식(aria-hidden).
 *
 * 같은 SVG 가 홈(HomeHero Arrow) · 인생 흐름(sections/icons ArrowIcon) · 캘린더(calendar/v9/ArrowIcon) ·
 * 상담사 CTA(CounselorCTA ArrowIcon)에 하나씩 있었다 — 새 화면은 이것을 쓴다(S1a). 기존 자리는
 * 시각 변화 0 이 확인될 때 옮긴다.
 *
 * size 를 주면 width/height 를 단다(알약 18 · 작은 알약 16). 안 주면 CSS 가 크기를 정한다(lrow 20).
 */
export default function ArrowIcon({ size, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}
