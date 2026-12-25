import { act, cleanup, render } from '@testing-library/react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialTable } from '@/lib/tarot/table/machine'
import { RESUME_KEY, RESUME_TTL_MS, toResume } from '@/lib/tarot/table/resume'
import { fakeApi, QUESTION } from '../../../fixtures/tarotTable'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'loading' }) }))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({ default: () => null }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))

import TarotTable from '@/components/tarot/table/TarotTable'

const LINE = 'Picking up where you left off.'
const app = <TarotTable api={fakeApi()} nonce="this-request" />

/** 손님이 석 장을 다 놓고 로그인하러 간 자리. */
const leave = (at = Date.now()) => {
  const state = { ...initialTable, step: 'signIn', question: QUESTION, picks: [3, 40, 77] } as const
  window.sessionStorage.setItem(RESUME_KEY, toResume(state, null, at) ?? '')
}

/** 서버가 보낸 화면. 브라우저가 하듯 첫 스크립트를 돌린다. */
function arrive() {
  const page = document.createElement('div')
  page.innerHTML = renderToString(app)
  document.head.append(...page.querySelectorAll('link')) // 글꼴을 미리 받는 줄은 머리로 간다.
  document.body.append(page)
  const table = page.firstElementChild as HTMLElement
  const script = table.firstElementChild as HTMLScriptElement
  const run = new Function('document', script.textContent ?? '')
  run({ currentScript: script })
  return { page, table, script }
}

let root: Root | undefined
beforeEach(() => window.sessionStorage.clear())
afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  cleanup()
  document.body.replaceChildren()
})

describe('coming back to the table', () => {
  it('marks the page before anything is drawn, only when this tab has a reading under way', () => {
    const first = arrive()
    expect(first.script.tagName).toBe('SCRIPT')
    expect(first.script.getAttribute('nonce')).toBe('this-request')
    expect(first.table.hasAttribute('data-back')).toBe(false)
    leave()
    const back = arrive()
    expect(back.table.hasAttribute('data-back')).toBe(true)
    expect(back.table.textContent).toContain(LINE)
    // 무엇을 물었는지는 서버도 이 스크립트도 모른다.
    expect(back.page.innerHTML).not.toContain(QUESTION)
  })

  it('goes on from the cards, and takes the mark away', () => {
    leave()
    const { page, table } = arrive()
    const wrong = vi.spyOn(console, 'error')
    act(() => {
      root = hydrateRoot(page, app, { onRecoverableError: (error) => wrong(error) })
    })
    expect(wrong).not.toHaveBeenCalled()
    expect(page.firstElementChild).toBe(table)
    expect(table.dataset.step).toBe('signIn')
    expect(table.hasAttribute('data-back')).toBe(false)
    expect(table.textContent).not.toContain(LINE)
    expect(table.querySelector('script')).toBeNull()
  })

  it('shows the start screen when what was left is too old', () => {
    leave(Date.now() - RESUME_TTL_MS - 1)
    const { page, table } = arrive()
    expect(table.hasAttribute('data-back')).toBe(true)
    act(() => {
      root = hydrateRoot(page, app)
    })
    expect(table.dataset.step).toBe('ask')
    expect(table.hasAttribute('data-back')).toBe(false)
  })

  it('has nothing to do for someone who came from another page of the site', () => {
    leave()
    const { container } = render(app)
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('[data-step]')?.getAttribute('data-step')).toBe('signIn')
  })
})
