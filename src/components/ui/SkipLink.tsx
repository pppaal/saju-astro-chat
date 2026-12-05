'use client'

/**
 * 'Skip to main content' — 문서의 첫 Tab 자리(루트 레이아웃 <body> 맨 앞).
 *
 * 목적지는 페이지 본문의 시작이다. 기본은 루트 레이아웃의 <main id="main-content"> 지만, 자기 상단 바를
 * 그 <main> 안에 그리는 화면(홈 · 인생 흐름 · 운세 달력 · 타로 · 상담사 · 어드민)에서 <main> 으로 가면
 * 다음 Tab 이 그 바(워드마크 · Sign in · 뒤로)부터 다시 시작한다(K1). 그런 화면은 바 바로 뒤에
 * <SkipTarget /> 을 두고, 이 링크는 누르는 순간 <main> 안의 그 자리로 포커스를 옮긴다(없으면 <main>).
 * 누를 때 찾으므로 클라이언트 이동 뒤에도 그 화면의 자리를 찾는다. 하이드레이션 전(JS 없음)엔 href 가
 * 그대로 <main> 으로 간다 — 예전 동작.
 *
 * 문구는 ko/en 한 쌍 — 레이아웃이 서버 로케일(enabledLocale)을 넘긴다(영어 전용 중엔 늘 'en').
 */

import type { MouseEvent } from 'react'
import { pick, type Bi, type Lang } from '@/lib/i18n/bi'
import { SKIP_TARGET_SELECTOR } from './SkipTarget'

/** 루트 레이아웃 <main> 의 id — src/app/layout.tsx 와 같아야 한다(singleMainLandmark 가드). */
export const MAIN_CONTENT_ID = 'main-content'

const SKIP_LABEL: Bi = { ko: '본문 바로가기', en: 'Skip to main content' }

/** 건너뛸 자리 — <main> 안의 SkipTarget, 없으면 <main> 자체. <main> 이 없으면 null. */
export function resolveSkipTarget(doc: Document = document): HTMLElement | null {
  const main = doc.getElementById(MAIN_CONTENT_ID)
  if (!main) return null
  return main.querySelector<HTMLElement>(SKIP_TARGET_SELECTOR) ?? main
}

function focusTarget(target: HTMLElement): void {
  // <main> 은 평소 포커스를 받지 않는다(빈 곳을 클릭할 때마다 <main> 에 포커스가 가지 않게) —
  // 건너뛸 때만 tabindex 를 달고, 포커스가 떠나면 뗀다.
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1')
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
  }
  target.focus()
}

export default function SkipLink({ locale }: { locale: Lang }) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // 새 탭 · 새 창 열기 같은 수정 클릭은 브라우저에 맡긴다. Enter 는 button 0 클릭으로 온다.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return
    }
    const target = resolveSkipTarget()
    if (!target) return
    event.preventDefault()
    focusTarget(target)
  }

  return (
    <a href="#main-content" className="skip-to-main" onClick={onClick}>
      {pick(SKIP_LABEL, locale)}
    </a>
  )
}
