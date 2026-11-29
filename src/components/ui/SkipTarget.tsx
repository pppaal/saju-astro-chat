/**
 * 건너뛰기 링크('Skip to main content', ./SkipLink)가 포커스를 옮겨 놓는 자리 — 페이지 본문의 시작.
 *
 * 대부분의 화면은 사이트 내비(GlobalHeader)를 <main> 밖에 두므로 루트 레이아웃의
 * <main id="main-content"> 이 곧 본문의 시작이다. 자기 상단 바를 <main> 안에 그리는 화면(홈 HomeNav ·
 * 인생 흐름 · 운세 달력 V9TopBar · 타로 AppShell · 상담사 AppHeader · 어드민 AdminNav)은 그 바 바로
 * 뒤에 이 자리를 하나 둔다 — 건너뛴 뒤 다음 Tab 이 바(워드마크 · Sign in · 뒤로 · 메뉴)가 아니라 본문
 * 첫 컨트롤에 선다(K1). <main> 맨 위에 이동 경로(breadcrumb, '홈 · 타로 · 카드 의미 사전')를 그리는 SEO
 * 페이지(타로 카드 · 일주 · 십신 · 띠/일간 궁합 · 띠 운세)도 내비로 보아 그 <nav> 바로 뒤에 둔다(M1,
 * owner decision 21).
 *
 * 한 페이지에 하나 — 상단 바 · 이동 경로를 그리는 파일만 쓴다(tests/a11y/singleMainLandmark.test.ts 가
 * 쓰는 파일과 개수를 지킨다). 흐름 밖(absolute · 0×0)이라 레이아웃이 한 픽셀도 바뀌지 않고, 조작
 * 요소가 아니라 포커스 테두리를 그리지 않는다. 훅이 없어 서버 · 클라이언트 공용.
 */

/** SkipLink 가 찾는 표지 — 이 속성은 이 컴포넌트만 단다. */
export const SKIP_TARGET_ATTR = 'data-skip-target'
export const SKIP_TARGET_SELECTOR = `[${SKIP_TARGET_ATTR}]`

export default function SkipTarget() {
  return (
    <div
      data-skip-target=""
      tabIndex={-1}
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', outline: 'none' }}
    />
  )
}
