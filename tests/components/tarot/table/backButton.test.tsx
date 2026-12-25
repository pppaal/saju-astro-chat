import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DRAWN, fakeApi, QUESTION } from '../../../fixtures/tarotTable'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated' }),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({ default: () => <p>google panel</p> }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))

import TarotTable from '@/components/tarot/table/TarotTable'
import { useBackButton } from '@/components/tarot/table/useBackButton'
import { initialTable, type TableState } from '@/lib/tarot/table/machine'

const step = () => (document.querySelector('[data-step]') as HTMLElement).dataset.step
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const pressBack = async () => {
  const popped = new Promise((resolve) =>
    window.addEventListener('popstate', resolve, { once: true })
  )
  await act(async () => {
    window.history.back()
    await popped
  })
}
const NEXT_STATE = { __NA: true, tree: ['tarot'] }

beforeEach(() => {
  // 메뉴는 열릴 때 이름을 물어본다.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}'))
  )
  window.sessionStorage.clear()
  window.history.pushState({ of: 'home' }, '', '/')
  window.history.pushState(NEXT_STATE, '', '/tarot')
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the phone’s Back button', () => {
  it('goes back one step at a time and keeps what was typed, then leaves', async () => {
    render(<TarotTable api={fakeApi()} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: QUESTION } })
    press('Start my reading')
    expect(step()).toBe('askBack')
    press('I’d go')
    press('Choose for me')
    expect(step()).toBe('choose')
    // Next 가 적어 둔 것이 그대로 있어야 페이지를 통째로 다시 열지 않는다.
    expect(window.history.state).toMatchObject(NEXT_STATE)
    expect(window.location.pathname).toBe('/tarot')

    await pressBack()
    expect(step()).toBe('mix')
    await pressBack()
    expect(step()).toBe('askBack')
    await pressBack()
    expect(step()).toBe('ask')
    expect(screen.getByRole('textbox')).toHaveValue(QUESTION)
    await pressBack()
    expect(window.location.pathname).toBe('/')
  })

  it('closes an open sheet and nothing else', async () => {
    render(<TarotTable api={fakeApi()} />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: QUESTION } })
    press('Start my reading')
    press('I’d go')
    press('Menu')
    expect(await screen.findByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
    await pressBack()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(step()).toBe('mix')
    await waitFor(() => expect(window.history.state).toMatchObject({ tarotTablePlace: 2 }))
    await pressBack()
    expect(step()).toBe('askBack')
  })
})

describe('where there is no step to go back to', () => {
  const Probe = ({ state, send }: { state: TableState; send: () => void }) => {
    useBackButton(state, send, true)
    return null
  }
  const turned: TableState = { ...initialTable, step: 'read', drawn: DRAWN, turned: 1 }

  it('leaves the page from the first open card instead of drawing again', async () => {
    const send = vi.fn()
    const { rerender } = render(<Probe state={{ ...initialTable, step: 'askBack' }} send={send} />)
    rerender(<Probe state={{ ...initialTable, step: 'mix' }} send={send} />)
    rerender(<Probe state={{ ...initialTable, step: 'choose' }} send={send} />)
    rerender(<Probe state={turned} send={send} />)
    window.history.back()
    await waitFor(() => expect(window.location.pathname).toBe('/'))
    expect(send).not.toHaveBeenCalled()
  })
})
