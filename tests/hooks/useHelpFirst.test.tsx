/**
 * The check behind "help lines first": the word list of the server, fetched only when it is needed,
 * and the short list of chat-i18n when that download is late or fails.
 */
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { detectCrisis } from '@/components/destiny-map/chat-i18n'
import { isSelfHarm } from '@/lib/safety/crisis'
import { CRISIS_EN, CRISIS_KO, ORDINARY_EN, ORDINARY_KO } from '../lib/safety/crisis.messages'
import { HELP_EN, HELP_KO, ORDINARY } from '../lib/safety/helpFirst.fixtures'

const SHORT_LIST = CRISIS_EN.find((text) => detectCrisis(text, 'en'))!
/** A fresh module, as on a page where nobody has typed yet. */
const fresh = () => import('@/hooks/useHelpFirst')

beforeEach(() => {
  vi.resetModules()
})
afterEach(() => {
  vi.doUnmock('@/lib/safety/crisis')
  vi.useRealTimers()
})

describe('needsHelp', () => {
  it('decides like the server, for every message of the tables', async () => {
    const { needsHelp } = await fresh()
    const crisis = [...CRISIS_EN, ...CRISIS_KO]
    const everyday = [...ORDINARY_EN, ...ORDINARY_KO]
    let missed = 0
    let stopped = 0
    for (const text of crisis) if ((await needsHelp(text)) !== isSelfHarm(text)) missed++
    for (const text of everyday) if (await needsHelp(text)) stopped++
    expect(missed).toBe(0)
    expect(stopped).toBe(everyday.filter(isSelfHarm).length)
  })

  it('waits at most 1.5 seconds for the list, then the short list decides', async () => {
    let arrive = () => {}
    const list = new Promise<{ isSelfHarm: typeof isSelfHarm }>((resolve) => {
      arrive = () => resolve({ isSelfHarm })
    })
    vi.doMock('@/lib/safety/crisis', () => list)
    const { needsHelp } = await fresh()
    vi.useFakeTimers()
    const answers: boolean[] = []
    for (const text of [HELP_EN, SHORT_LIST, ORDINARY]) {
      const answer = needsHelp(text)
      await vi.advanceTimersByTimeAsync(1400)
      let settled = false
      void answer.then(() => (settled = true))
      await vi.advanceTimersByTimeAsync(0)
      expect(settled).toBe(false)
      await vi.advanceTimersByTimeAsync(100)
      answers.push(await answer)
    }
    expect(answers).toEqual([false, true, false])

    vi.useRealTimers()
    arrive()
    await vi.waitFor(async () => expect(await needsHelp(HELP_EN)).toBe(true))
  })

  it('a phone that stands still for two seconds does not use up the wait', async () => {
    let arrive = () => {}
    const list = new Promise<{ isSelfHarm: typeof isSelfHarm }>((resolve) => {
      arrive = () => resolve({ isSelfHarm })
    })
    vi.doMock('@/lib/safety/crisis', () => list)
    const { needsHelp } = await fresh()
    const answer = needsHelp(HELP_EN)
    // The page is busy with something else; the list has arrived meanwhile, but nobody could take it in.
    for (const end = performance.now() + 2000; performance.now() < end; );
    setTimeout(arrive, 20)
    expect(await answer).toBe(true)
  })

  it('the slow first check is done while the visitor types, not when they send', async () => {
    const check = vi.fn(() => false)
    vi.doMock('@/lib/safety/crisis', () => ({ isSelfHarm: check }))
    const { preloadHelpCheck } = await fresh()
    await preloadHelpCheck()
    await vi.waitFor(() => expect(check.mock.calls).toEqual([['']]))
  })

  it('a failed download: the short list decides, and the next message tries again', async () => {
    let online = false
    vi.doMock('@/lib/safety/crisis', () => {
      if (!online) throw new Error('offline')
      return { isSelfHarm }
    })
    const { needsHelp } = await fresh()
    expect(await needsHelp(SHORT_LIST)).toBe(true)
    expect(await needsHelp(HELP_EN)).toBe(false)
    online = true
    vi.resetModules()
    expect(await (await fresh()).needsHelp(HELP_EN)).toBe(true)
  })
})

describe('useHelpFirst', () => {
  it('opens in the language of the message and closes again', async () => {
    const { useHelpFirst } = await fresh()
    const { result } = renderHook(() => useHelpFirst('en'))
    const ask = async (text: string) => {
      let answer: Awaited<ReturnType<typeof result.current.ask>> = null
      await act(async () => {
        answer = await result.current.ask(text)
      })
      return answer
    }
    expect(await ask(HELP_KO)).toBe('ko')
    expect(result.current).toMatchObject({ lang: 'ko', open: true })
    act(() => result.current.close())
    expect(result.current).toMatchObject({ lang: 'ko', open: false, focusToken: 1 })
    expect(await ask(HELP_EN)).toBe('en')
    expect(await ask(ORDINARY)).toBeNull()
    expect(result.current).toMatchObject({ lang: null, open: false })
  })

  it('stops the second of two quick sends, and a send whose page is gone', async () => {
    const { useHelpFirst } = await fresh()
    const { result, unmount } = renderHook(() => useHelpFirst('en'))
    await act(async () => {
      const both = [result.current.ask(ORDINARY), result.current.ask(ORDINARY)]
      expect(await Promise.all(both)).toEqual([null, 'stop'])
    })
    const late = result.current.ask(HELP_EN)
    unmount()
    expect(await late).toBe('stop')
  })

  it('stops a second send that comes after the answer but before the page has changed', async () => {
    const { useHelpFirst } = await fresh()
    const { result } = renderHook(() => useHelpFirst('en'))
    // Inside act nothing is drawn yet, as on a slow phone: the box still holds the text.
    await act(async () => {
      expect(await result.current.ask(ORDINARY)).toBeNull()
      expect(await result.current.ask(ORDINARY)).toBe('stop')
    })
    await act(async () => {
      expect(await result.current.ask(ORDINARY)).toBeNull()
    })
  })
})
