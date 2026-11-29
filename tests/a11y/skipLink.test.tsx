/**
 * 건너뛰기 링크(K1) — 'Skip to main content' 는 페이지 본문의 시작으로 포커스를 옮긴다.
 *
 * - <main id="main-content"> 안에 자기 상단 바를 그리는 화면(홈 HomeNav 등)은 바 뒤에 <SkipTarget /> 을
 *   두고, 링크는 그 자리에 포커스를 둔다 → 다음 Tab 은 바가 아니라 본문 첫 컨트롤.
 * - 자리가 없는 화면(사이트 내비가 <main> 밖)은 <main> 자체에 포커스(잠깐 tabindex=-1, 떠나면 뗀다).
 * - 수정 클릭(새 탭 등) · <main> 이 없는 문서는 브라우저에 맡긴다(href="#main-content").
 * - 문구는 ko/en 한 쌍(영어 전용 중엔 레이아웃이 늘 'en' 을 넘긴다).
 * 실제 브라우저의 Tab 순서는 e2e/public-pages-smoke.spec.ts 의 'Skip link lands on the page content'.
 */

import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import React from 'react'
import SkipLink, { MAIN_CONTENT_ID, resolveSkipTarget } from '@/components/ui/SkipLink'
import SkipTarget, { SKIP_TARGET_SELECTOR } from '@/components/ui/SkipTarget'

afterEach(() => cleanup())

function Page({ withTopBar }: { withTopBar: boolean }) {
  return (
    <>
      <SkipLink locale="en" />
      <main id={MAIN_CONTENT_ID}>
        {withTopBar ? (
          <>
            <header>
              <nav>
                <a href="/">destinypal home</a>
                <button type="button">Sign in</button>
              </nav>
            </header>
            <SkipTarget />
          </>
        ) : null}
        <section>
          <h1>Headline</h1>
          <button type="button">Get my card</button>
        </section>
      </main>
    </>
  )
}

const skipLink = () => screen.getByRole('link', { name: 'Skip to main content' })

describe('SkipLink', () => {
  it('href 는 레이아웃의 <main> — JS 전에도 본문 쪽으로 간다', () => {
    render(<SkipLink locale="en" />)
    expect(skipLink()).toHaveAttribute('href', '#main-content')
    expect(skipLink()).toHaveClass('skip-to-main')
  })

  it('문구는 ko/en 한 쌍', () => {
    render(<SkipLink locale="ko" />)
    expect(screen.getByRole('link', { name: '본문 바로가기' })).toHaveAttribute(
      'href',
      '#main-content'
    )
  })

  it('<main> 안에 상단 바가 있으면 그 뒤의 SkipTarget 에 포커스', () => {
    const { container } = render(<Page withTopBar />)
    const target = container.querySelector<HTMLElement>(SKIP_TARGET_SELECTOR)!
    expect(resolveSkipTarget()).toBe(target)

    const notPrevented = fireEvent.click(skipLink())
    expect(notPrevented).toBe(false) // 브라우저의 해시 이동 대신 포커스를 옮겼다
    expect(document.activeElement).toBe(target)
    // 자리는 상단 바 뒤 · 본문 앞 — 다음 Tab 은 바(워드마크 · Sign in)가 아니라 본문 CTA.
    const header = container.querySelector('header')!
    const cta = screen.getByRole('button', { name: 'Get my card' })
    expect(header.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(target.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(header.contains(target)).toBe(false)
  })

  it('SkipTarget 은 tabindex=-1 · 흐름 밖 0×0 · 테두리 없음', () => {
    const { container } = render(<SkipTarget />)
    const target = container.firstElementChild as HTMLElement
    expect(target).toHaveAttribute('tabindex', '-1')
    expect(target).toHaveAttribute('data-skip-target', '')
    expect(target.style.position).toBe('absolute')
    expect(target.style.width).toBe('0px')
    expect(target.style.height).toBe('0px')
    expect(target.style.outlineStyle).toBe('none')
    expect(target.textContent).toBe('')
  })

  it('자리가 없으면 <main> 에 포커스 — tabindex 는 건너뛸 때만 달고 떠나면 뗀다', () => {
    render(<Page withTopBar={false} />)
    const main = document.getElementById(MAIN_CONTENT_ID)!
    expect(main).not.toHaveAttribute('tabindex')
    expect(resolveSkipTarget()).toBe(main)

    expect(fireEvent.click(skipLink())).toBe(false)
    expect(document.activeElement).toBe(main)
    expect(main).toHaveAttribute('tabindex', '-1')

    screen.getByRole('button', { name: 'Get my card' }).focus()
    expect(main).not.toHaveAttribute('tabindex')
  })

  it('수정 클릭(새 탭 · 새 창)은 브라우저에 맡긴다', () => {
    render(<Page withTopBar />)
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) {
      expect(fireEvent.click(skipLink(), init)).toBe(true)
      expect(document.activeElement).toBe(document.body)
    }
  })

  it('<main> 이 없는 문서에선 아무것도 가로채지 않는다', () => {
    render(<SkipLink locale="en" />)
    expect(resolveSkipTarget()).toBeNull()
    expect(fireEvent.click(skipLink())).toBe(true)
  })
})
