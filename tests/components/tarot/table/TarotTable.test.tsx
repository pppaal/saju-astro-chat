import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TableApi } from '@/lib/tarot/table/api'
import { RESUME_KEY } from '@/lib/tarot/table/resume'
import { fakeApi, QUESTION, READING_JSON, SAID } from '../../../fixtures/tarotTable'

const session = vi.hoisted(() => ({ status: 'authenticated' }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: session.status === 'authenticated' ? { user: { id: 'user-1' } } : null,
    status: session.status,
  }),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({ default: () => <p>google panel</p> }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))

import TarotTable from '@/components/tarot/table/TarotTable'

const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
/** 첫 카드는 값을 말하고, 그다음 카드들은 말하지 않는다. */
const FIRST_TURN = 'Turn it for me uses 1 credit'
const TO_THE_ANSWER = [
  'And if I look?',
  'Turn it for me',
  'So what tips it?',
  'Turn it for me',
  'So, what do I do now?',
]

async function toFirstCard(api: TableApi) {
  const view = render(
    <StrictMode>
      <TarotTable api={api} />
    </StrictMode>
  )
  fireEvent.change(screen.getByLabelText('Your question'), { target: { value: QUESTION } })
  tap('Start my reading')
  tap('I’d go')
  tap('Choose for me')
  tap('Keep these')
  return view
}

beforeEach(() => {
  session.status = 'authenticated'
  window.sessionStorage.clear()
  // 움직임을 줄인 기기: 카드는 바로 넘어가고 말은 한 번에 나온다.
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

describe('TarotTable with a stand-in server', () => {
  it('can be walked from the question to the end, asking for one paid reading', async () => {
    const api = fakeApi()
    const read = vi.spyOn(api, 'read')
    const save = vi.spyOn(api, 'save')
    const reply = vi.spyOn(api, 'reply')
    await toFirstCard(api)
    const turn = await screen.findByRole('button', { name: FIRST_TURN })
    expect(read).not.toHaveBeenCalled()
    fireEvent.click(turn)
    await screen.findByText(SAID[0])
    expect(document.body.textContent).toContain(READING_JSON.opening)
    TO_THE_ANSWER.forEach(tap)
    for (const paragraph of READING_JSON.overall.split('\n\n')) {
      expect(document.body.textContent).toContain(paragraph)
    }

    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'The people' } })
    tap('Send 1 credit')
    await screen.findByText(/Then start with the people/)
    expect(reply).toHaveBeenCalledTimes(1)

    expect(read).toHaveBeenCalledTimes(1)
    expect(read.mock.calls[0][0]).toMatchObject({
      question: QUESTION,
      drawKey: 'draw-key',
      told: { kind: 'option', optionId: 'go' },
      count: 3,
    })
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('stops a guest before the draw, and carries on by itself after sign-in', async () => {
    session.status = 'unauthenticated'
    const api = fakeApi()
    const deal = vi.spyOn(api, 'deal')
    const view = await toFirstCard(api)
    expect(await screen.findByText('google panel')).toBeTruthy()
    expect(deal).not.toHaveBeenCalled()
    view.unmount()

    session.status = 'authenticated'
    render(<TarotTable api={api} />)
    await screen.findByRole('button', { name: FIRST_TURN })
    expect(deal).toHaveBeenCalledTimes(1)
  })

  it('asks to sign in once when the server no longer knows the session', async () => {
    const api = fakeApi({ deal: async () => ({ ok: false, problem: 'signIn' }) })
    const deal = vi.spyOn(api, 'deal')
    await toFirstCard(api)
    await screen.findByText('google panel')
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(deal).toHaveBeenCalledTimes(1)
  })

  it('never spends a returned credit by itself after a reload', async () => {
    const api = fakeApi({
      read: async () => ({ kind: 'failed', refund: 'back', problem: 'error' }),
    })
    const view = await toFirstCard(api)
    fireEvent.click(await screen.findByRole('button', { name: /uses 1 credit/ }))
    await screen.findByRole('alert')
    view.unmount()

    const again = fakeApi()
    const read = vi.spyOn(again, 'read')
    const deal = vi.spyOn(again, 'deal')
    render(<TarotTable api={again} />)
    fireEvent.click(await screen.findByRole('button', { name: FIRST_TURN }))
    expect(deal).not.toHaveBeenCalled()
    await screen.findByText(SAID[0])
    expect(read).toHaveBeenCalledTimes(1)
    expect(read.mock.calls[0][0].drawKey).toBe('draw-key')
  })

  it('looks for the finished reading first after a reload', async () => {
    const api = fakeApi({ read: () => new Promise(() => {}) })
    const view = await toFirstCard(api)
    fireEvent.click(await screen.findByRole('button', { name: /uses 1 credit/ }))
    await screen.findByText('Let me look at this one.')
    const turnId = JSON.parse(window.sessionStorage.getItem(RESUME_KEY) as string).turnId
    view.unmount()

    const { READING } = await import('../../../fixtures/tarotTable')
    const again = fakeApi({ recover: async () => READING })
    const recover = vi.spyOn(again, 'recover')
    const read = vi.spyOn(again, 'read')
    render(<TarotTable api={again} />)
    await screen.findByText(SAID[0])
    expect(recover.mock.calls).toEqual([
      [{ turnId, drawKey: 'draw-key', count: 3, askedAt: expect.any(Number) }],
    ])
    expect(read).not.toHaveBeenCalled()
  })

  it('asks for nothing more once the person has left', async () => {
    const view = await toFirstCard(fakeApi({ read: () => new Promise(() => {}) }))
    fireEvent.click(await screen.findByRole('button', { name: /uses 1 credit/ }))
    view.unmount()

    let answer: (reading: null) => void = () => {}
    const again = fakeApi({ recover: () => new Promise((resolve) => (answer = resolve)) })
    const read = vi.spyOn(again, 'read')
    const back = render(<TarotTable api={again} />)
    await screen.findByText('Let me look at this one.')
    back.unmount()
    await act(async () => answer(null))
    expect(read).not.toHaveBeenCalled()
  })

  it('says the credit is back only when the server said so', async () => {
    const api = fakeApi({
      read: async () => ({ kind: 'failed', refund: 'checking', problem: 'error' }),
    })
    const read = vi.spyOn(api, 'read')
    await toFirstCard(api)
    fireEvent.click(await screen.findByRole('button', { name: /uses 1 credit/ }))
    expect((await screen.findByRole('alert')).textContent).not.toMatch(/is back/)
    read.mockResolvedValue({ kind: 'failed', refund: 'back', problem: 'error' })
    tap('Try again')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/credit is back/))
    // 돌려받은 뒤에는 서버가 다시 받는다 — 단추가 값을 말해야 한다.
    expect(screen.getByRole('button', { name: 'Try again (uses 1 credit)' })).toBeTruthy()
    const turns = read.mock.calls.map(([req]) => req.turnId)
    expect(new Set(turns).size).toBe(2)
  })

  it('sends a lost answer again under the same key, and a refused one under a new key', async () => {
    const lost = { kind: 'failed', refund: 'checking', problem: 'error', lost: true } as const
    const api = fakeApi({ reply: async () => lost })
    const reply = vi.spyOn(api, 'reply')
    await toFirstCard(api)
    fireEvent.click(await screen.findByRole('button', { name: /uses 1 credit/ }))
    for (const name of TO_THE_ANSWER) {
      fireEvent.click(await screen.findByRole('button', { name }))
    }
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'The people' } })
    const send = async (times: number) => {
      tap('Send 1 credit')
      await waitFor(() => expect(reply).toHaveBeenCalledTimes(times))
      await screen.findByRole('alert')
    }
    await send(1)
    reply.mockResolvedValue({ ...lost, refund: 'back', lost: false })
    await send(2)
    await send(3)
    const keys = reply.mock.calls.map(([, key]) => key)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[1])
  })

  it('asks once however fast a paid button is pressed', async () => {
    const api = fakeApi({
      read: async () => ({ kind: 'failed', refund: 'back', problem: 'error' }),
    })
    const read = vi.spyOn(api, 'read')
    const reply = vi.spyOn(api, 'reply')
    /** 화면이 다시 그려지기 전에 두 번. */
    const twice = (button: HTMLElement) =>
      act(() => {
        button.click()
        button.click()
      })
    await toFirstCard(api)
    twice(await screen.findByRole('button', { name: FIRST_TURN }))
    const again = await screen.findByRole('button', { name: 'Try again (uses 1 credit)' })
    expect(read).toHaveBeenCalledTimes(1)

    read.mockImplementation(fakeApi().read)
    twice(again)
    for (const name of TO_THE_ANSWER) {
      fireEvent.click(await screen.findByRole('button', { name }))
    }
    expect(read).toHaveBeenCalledTimes(2)

    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'The people' } })
    twice(screen.getByRole('button', { name: 'Send 1 credit' }))
    await screen.findByText(/Then start with the people/)
    expect(reply).toHaveBeenCalledTimes(1)
  })

  it('puts the cards down when someone needs help', async () => {
    await act(async () => {
      render(<TarotTable api={fakeApi()} />)
    })
    fireEvent.change(screen.getByLabelText('Your question'), {
      target: { value: 'I want to kill myself' },
    })
    tap('Start my reading')
    expect(screen.getByRole('link', { name: /Call 988/ }).getAttribute('href')).toBe('tel:988')
    expect(window.sessionStorage.getItem(RESUME_KEY)).toBeNull()
  })
})
