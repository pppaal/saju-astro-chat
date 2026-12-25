import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TableApi } from '@/lib/tarot/table/api'
import { initialTable, type TableState } from '@/lib/tarot/table/machine'
import { RESUME_KEY, toResume } from '@/lib/tarot/table/resume'
import { seatsFor } from '@/lib/tarot/table/seats'
import { DRAWN, fakeApi, QUESTION, READING, SAID } from '../../../fixtures/tarotTable'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { id: 'user-1' } }, status: 'authenticated' }),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({ default: () => null }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))

import { buzz, play, setFeel } from '@/components/tarot/table/feel'
import TarotTable from '@/components/tarot/table/TarotTable'

const TO_ANSWER = 'Go straight to the answer'
const table = () => document.querySelector('[data-step]')!
const toggle = (name: string) => screen.getByRole('switch', { name }) as HTMLInputElement
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
/** 메뉴를 열고 그 안을 본다. */
const menu = async () => {
  tap('Menu')
  return within(await screen.findByRole('dialog', { name: 'Menu' }))
}

/** 그 휴대폰이 "동작 줄이기"를 켜 두었나. */
const phone = (lessMotion: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: lessMotion && query.includes('prefers-reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))

/** 카드가 놓여 있는 상. */
function atTurn(api: TableApi) {
  const state: TableState = {
    ...initialTable,
    step: 'turn',
    question: QUESTION,
    seats: seatsFor(QUESTION, 3),
    picks: [0, 1, 2],
    drawn: DRAWN,
    drawKey: 'draw-key',
    dealtAt: Date.now(),
  }
  window.sessionStorage.setItem(RESUME_KEY, toResume(state, 'user-1', Date.now()) ?? '')
  return render(<TarotTable api={api} />)
}

/** 소리가 몇 번 났는지 센다. */
function speakers() {
  const heard = { made: 0, played: 0 }
  const node = { connect: (to: unknown) => to }
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running'
      sampleRate = 100
      destination = {}
      constructor() {
        heard.made++
      }
      createBuffer = (_: number, length: number) => ({
        getChannelData: () => new Float32Array(length),
      })
      createBufferSource = () => ({ ...node, buffer: null, start: () => heard.played++ })
      createBiquadFilter = () => ({ ...node, type: '', frequency: { value: 0 }, Q: { value: 0 } })
      createGain = () => ({ ...node, gain: { value: 0 } })
    }
  )
  return heard
}

beforeEach(() => {
  // 메뉴는 열릴 때 이름을 물어본다.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}'))
  )
  window.sessionStorage.clear()
  phone(false)
})
afterEach(() => {
  cleanup()
  setFeel({ sound: false, calm: null })
  vi.unstubAllGlobals()
})

describe('sound', () => {
  it('stays off until it is switched on in the menu, and then lasts as long as the tab', async () => {
    const heard = speakers()
    render(<TarotTable api={fakeApi()} />)
    play('flip')
    expect(heard.made).toBe(0)
    await menu()
    expect(toggle('Sound').checked).toBe(false)
    fireEvent.click(toggle('Sound'))
    expect(toggle('Sound').checked).toBe(true)
    // 켜자마자 한 번 들려준다.
    expect(heard).toEqual({ made: 1, played: 1 })

    vi.resetModules()
    const reloaded = await import('@/components/tarot/table/feel')
    reloaded.play('slide')
    expect(heard.played).toBe(2)
    fireEvent.click(toggle('Sound'))
    play('flip')
    expect(heard.played).toBe(2)
  })
})

describe('less motion', () => {
  it('follows the phone until someone chooses', async () => {
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { vibrate }))
    phone(true)
    render(<TarotTable api={fakeApi()} />)
    expect(table().hasAttribute('data-calm')).toBe(true)
    buzz(6)
    expect(vibrate).not.toHaveBeenCalled()
    await menu()
    expect(toggle('Less motion').checked).toBe(true)
    fireEvent.click(toggle('Less motion'))
    expect(table().hasAttribute('data-calm')).toBe(false)
    buzz(6)
    expect(vibrate).toHaveBeenCalledWith(6)
  })
})

describe('straight to the answer', () => {
  it('is offered only after the first card was paid for, and asks for nothing more', async () => {
    phone(true)
    const api = fakeApi()
    const read = vi.spyOn(api, 'read')
    atTurn(api)
    const first = await screen.findByRole('button', { name: /^Turn it for me/ })
    expect((await menu()).queryByRole('button', { name: TO_ANSWER })).toBeNull()
    tap('Close menu')
    fireEvent.click(first)
    await screen.findByText(SAID[0])
    fireEvent.click((await menu()).getByRole('button', { name: TO_ANSWER }))
    expect(table().getAttribute('data-step')).toBe('answer')
    expect(await screen.findByRole('button', { name: 'Keep this page' })).toBeTruthy()
    // 뒤집지 않은 두 장도 앞면으로 놓여 있다.
    await waitFor(() => expect(screen.getAllByRole('img').length).toBeGreaterThanOrEqual(3))
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('waits there when the reader is still writing', async () => {
    phone(true)
    const api = fakeApi({ read: () => new Promise(() => {}), recover: async () => READING })
    atTurn(api)
    fireEvent.click(await screen.findByRole('button', { name: /^Turn it for me/ }))
    fireEvent.click((await menu()).getByRole('button', { name: TO_ANSWER }))
    expect(table().getAttribute('data-step')).toBe('answer')
    expect(document.body.textContent).toContain('Let me')
  })
})
