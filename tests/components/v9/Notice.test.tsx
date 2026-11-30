/**
 * Notice — 알림 줄(S1a): mono 라벨 + 문장, 선택 행동 하나(링크/버튼)와 닫기(×). role="status"
 * (announce=false 면 없음). 닫기 이름은 ko/en 쌍(v9Copy CONTROLS.dismiss). CSS 는 --paper-2 바탕 위
 * 먹/--body 글자만(빨강 없음).
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { fireEvent, render, screen } from '@testing-library/react'
import Notice from '@/components/v9/Notice'

const CSS = readFileSync(
  path.resolve(__dirname, '../../../src/components/v9/Notice.module.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '')

describe('Notice', () => {
  it('라벨 + 문장, 기본 role="status"', () => {
    render(
      <Notice label="Checkout" locale="en">
        Checkout closed. You weren&apos;t charged.
      </Notice>
    )
    const notice = screen.getByRole('status')
    expect(notice).toHaveTextContent('Checkout')
    expect(notice).toHaveTextContent("Checkout closed. You weren't charged.")
    expect(notice).toHaveAttribute('data-v9-notice')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('announce=false 면 라이브 영역이 아니다', () => {
    render(
      <Notice locale="en" announce={false} testId="n">
        Always here
      </Notice>
    )
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByTestId('n')).toHaveTextContent('Always here')
  })

  it('행동 버튼 — onClick', () => {
    const onClick = vi.fn()
    render(
      <Notice label="Balance" locale="en" action={{ label: 'Top up', onClick }}>
        2 questions left
      </Notice>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Top up' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('행동 링크 — href', () => {
    render(
      <Notice
        locale="en"
        action={{ label: 'Back to your conversation', href: '/destiny-counselor' }}
      >
        Checkout closed.
      </Notice>
    )
    expect(screen.getByRole('link', { name: 'Back to your conversation' })).toHaveAttribute(
      'href',
      '/destiny-counselor'
    )
  })

  it('닫기 — onDismiss, 이름은 locale 에 따라 Dismiss / 알림 닫기', () => {
    const onDismiss = vi.fn()
    const { rerender } = render(
      <Notice locale="en" onDismiss={onDismiss}>
        2 questions left
      </Notice>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
    rerender(
      <Notice locale="ko" onDismiss={onDismiss}>
        2개 남았어요
      </Notice>
    )
    expect(screen.getByRole('button', { name: '알림 닫기' })).toBeInTheDocument()
  })

  it('CSS — --paper-2 바탕, 글자는 --ink/--body 만(--mute · --seal 없음)', () => {
    expect(CSS).toMatch(/\.notice\s*\{[^}]*background:\s*var\(--paper-2\)/)
    expect(CSS).not.toMatch(/var\(--seal/)
    expect(CSS).not.toMatch(/color:\s*var\(--mute\)/)
  })
})
