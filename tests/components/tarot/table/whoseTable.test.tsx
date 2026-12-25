import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TableApi } from '@/lib/tarot/table/api'
import { initialTable, type TableState } from '@/lib/tarot/table/machine'
import { RESUME_KEY, toResume } from '@/lib/tarot/table/resume'
import { seatsFor } from '@/lib/tarot/table/seats'
import { DRAWN, fakeApi, QUESTION, READING, SAID } from '../../../fixtures/tarotTable'

const session = vi.hoisted(() => ({ id: null as string | null, status: 'authenticated' }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: session.id ? { user: { id: session.id } } : null, ...session }),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({ default: () => <p>google panel</p> }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))

import TarotTable from '@/components/tarot/table/TarotTable'

const signIn = (id: string | null, status = id ? 'authenticated' : 'unauthenticated') =>
  Object.assign(session, { id, status })
const table = () => document.querySelector('[data-step]') as HTMLElement
const page = () => document.body.textContent ?? ''

/** 에이가 첫 카드를 뒤집고 읽던 자리를 남겨 두었다. */
function annaLeft(over: Partial<TableState> = {}) {
  const state: TableState = {
    ...initialTable,
    step: 'read',
    question: QUESTION,
    seats: seatsFor(QUESTION, 3),
    picks: [0, 1, 2],
    drawn: DRAWN,
    drawKey: 'draw-key',
    dealtAt: Date.now(),
    turnId: 'turn-anna',
    askedAt: Date.now(),
    turned: 1,
    ...over,
  }
  window.sessionStorage.setItem(RESUME_KEY, toResume(state, 'anna', Date.now()) ?? '')
}

function open(over: Partial<TableApi> = {}) {
  const api = fakeApi({ recover: async () => READING, ...over })
  const calls = {
    read: vi.spyOn(api, 'read'),
    recover: vi.spyOn(api, 'recover'),
    deal: vi.spyOn(api, 'deal'),
  }
  const app = <TarotTable api={api} />
  const view = render(app)
  return { ...calls, again: () => view.rerender(<TarotTable api={api} />) }
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

beforeEach(() => {
  signIn('anna')
  window.sessionStorage.clear()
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

describe('a table belongs to the person who sat down', () => {
  it.each([
    ['another person', 'ben'],
    ['a signed-out visitor', null],
  ])('%s in the same tab starts from the first page and pays for nothing', async (_who, id) => {
    annaLeft()
    signIn(id)
    const { read, recover, deal } = open()
    await settle()
    expect(table().dataset.step).toBe('ask')
    expect(page()).not.toContain(QUESTION)
    expect(page()).not.toContain(DRAWN[0].card.name)
    expect(window.sessionStorage.getItem(RESUME_KEY)).toBeNull()
    for (const call of [read, recover, deal]) expect(call).not.toHaveBeenCalled()
  })

  it('waits until it knows who is there, and only then opens it', async () => {
    annaLeft()
    signIn(null, 'loading')
    const { recover, again } = open()
    expect(table().hasAttribute('data-back')).toBe(true)
    expect(page()).toContain('Picking up where you left off.')
    expect(page()).not.toContain(QUESTION)
    expect(recover).not.toHaveBeenCalled()
    signIn('anna')
    again()
    await screen.findByText(SAID[0])
    expect(table().hasAttribute('data-back')).toBe(false)
  })

  it('is cleared at once when the person changes while it is open', async () => {
    annaLeft()
    const { read, again } = open()
    await screen.findByText(SAID[0])
    signIn('ben')
    again()
    await settle()
    expect(table().dataset.step).toBe('ask')
    expect(page()).not.toMatch(SAID[0])
    expect(window.sessionStorage.getItem(RESUME_KEY)).toBeNull()
    expect(read).not.toHaveBeenCalled()
  })

  it('goes on for a guest who signs in', async () => {
    signIn(null)
    const { deal, again } = open()
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: QUESTION } })
    for (const name of ['Start my reading', 'I’d go', 'Choose for me', 'Keep these']) {
      fireEvent.click(screen.getByRole('button', { name }))
    }
    await screen.findByText('google panel')
    signIn('anna')
    again()
    await screen.findByRole('button', { name: 'Turn it for me uses 1 credit' })
    expect(deal).toHaveBeenCalledTimes(1)
    expect(JSON.parse(window.sessionStorage.getItem(RESUME_KEY) ?? '').user).toBe('anna')
  })
})

describe('a reload never spends a credit', () => {
  it('covers the cards when the reading is gone, and asks again only on a press', async () => {
    annaLeft()
    const { read, recover } = open({ recover: async () => null })
    const turn = await screen.findByRole('button', { name: 'Turn it for me uses 1 credit' })
    expect(recover).toHaveBeenCalledTimes(1)
    expect(page()).toContain('your cards are face down again')
    expect(page()).toContain('uses 1 credit, unless you’ve already paid for this reading.')
    await settle()
    expect(read).not.toHaveBeenCalled()

    fireEvent.click(turn)
    await screen.findByText(SAID[0])
    expect(read).toHaveBeenCalledTimes(1)
    // 돌려받은 이름으로 다시 청하면 그 이름의 환불은 이미 쓰였다.
    expect(read.mock.calls[0][0].turnId).not.toBe('turn-anna')
    expect(read.mock.calls[0][0].drawKey).toBe('draw-key')
  })

  it('names the price of seven cards the same way', async () => {
    const drawn = Array.from({ length: 7 }, (_, i) => DRAWN[i % 3])
    annaLeft({ count: 7, seats: seatsFor(QUESTION, 7), picks: [0, 1, 2, 3, 4, 5, 6], drawn })
    const { read } = open({ recover: async () => null })
    await screen.findByRole('button', { name: 'Turn it for me uses 2 credits' })
    expect(read).not.toHaveBeenCalled()
  })
})
