import { describe, it, expect, vi, afterEach } from 'vitest'
import { LOGIN_INTENT_EVENT, readLoginIntent, signalLoginIntent } from '@/lib/auth/loginIntent'

describe('loginIntent', () => {
  const listeners: Array<(e: Event) => void> = []
  afterEach(() => {
    for (const l of listeners.splice(0)) window.removeEventListener(LOGIN_INTENT_EVENT, l)
  })

  function listen() {
    const spy = vi.fn((e: Event) => readLoginIntent(e))
    listeners.push(spy)
    window.addEventListener(LOGIN_INTENT_EVENT, spy)
    return spy
  }

  it('dispatches a window event carrying the source and force flag', () => {
    const spy = listen()
    signalLoginIntent({ source: 'google', force: true })
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.results[0]?.value).toEqual({ source: 'google', force: true })
  })

  it('defaults to a non-forced panel intent when detail is missing or malformed', () => {
    expect(readLoginIntent(new Event(LOGIN_INTENT_EVENT))).toEqual({
      source: 'panel',
      force: false,
    })
    expect(
      readLoginIntent(
        new CustomEvent(LOGIN_INTENT_EVENT, { detail: { source: 'evil', force: 'yes' } })
      )
    ).toEqual({ source: 'panel', force: false })
  })
})
