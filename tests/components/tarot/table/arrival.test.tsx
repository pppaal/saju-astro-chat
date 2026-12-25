import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextWords } from '@/components/tarot/table/nextWords'
import { Pieces } from '@/components/tarot/table/ReaderWords'
import { useArrival, wordsIn, type Part } from '@/components/tarot/table/useArrival'
import { useOpening } from '@/components/tarot/table/useOpening'
import type { TextPiece } from '@/lib/tarot/table/looks'
import { seatsFor } from '@/lib/tarot/table/seats'
import { QUESTION } from '../../../fixtures/tarotTable'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())
/** 잘게 나눠 흘린다 — 화면이 바뀐 다음에야 다음 시계가 걸리는 곳이 많다. */
const wait = (ms: number) => {
  for (let left = ms; left > 0; left -= 20) act(() => vi.advanceTimersByTime(20))
}

describe('the reader’s words arriving', () => {
  const PARTS: Part[] = [
    { pieces: [{ text: 'Look at his head.', spot: 'face' }, { text: ' It’s right down.' }] },
    { pieces: [{ text: 'He’ll get there. ' }, { text: 'Mind the feet.', spot: 'feet' }] },
  ]
  const start = (arrive: boolean) => {
    const seen: Array<string | undefined> = []
    const onLook = ({ spot }: TextPiece) => seen.push(spot)
    const hook = renderHook(() => useArrival({ parts: PARTS, arrive, onLook }))
    return { seen, arrival: () => hook.result.current }
  }

  it('says one paragraph after another and circles a spot when it is named', () => {
    const { seen, arrival } = start(true)
    expect(arrival()).toMatchObject({ said: 0, saying: null })
    wait(500)
    expect(arrival()).toMatchObject({ said: 0, saying: 0 })
    wait(200)
    expect(seen).toEqual(['face'])
    wait(600)
    expect(arrival().said).toBe(1)
    wait(2000)
    expect(arrival()).toMatchObject({ said: 2, saying: null })
    expect(seen).toEqual(['face', 'feet'])
  })

  it('can be told to stop waiting, and circles the next spot at once', () => {
    const { seen, arrival } = start(true)
    act(() => arrival().all())
    expect(arrival()).toMatchObject({ said: 2, saying: null })
    expect(seen).toEqual(['face'])
    wait(5000)
    expect(seen).toEqual(['face'])
  })

  it('shows everything at once when nothing should move', () => {
    const { seen, arrival } = start(false)
    expect(arrival().said).toBe(2)
    expect(seen).toEqual(['face'])
  })

  it('lets a finger or a key press the words that point, without leaving the sentence', () => {
    const [onSpot, onCard] = [vi.fn(), vi.fn()]
    const pieces = [{ text: 'Look at his head', spot: 'face' }, { text: ', then ' }]
    const { container } = render(
      <p>
        <Pieces pieces={[...pieces, { text: 'The Fool', card: 1 }]} {...{ onSpot, onCard }} />
      </p>
    )
    expect(container.textContent).toBe('Look at his head, then The Fool')
    const [head, fool] = screen.getAllByRole('button')
    fireEvent.click(head)
    fireEvent.keyDown(head, { key: 'Enter' })
    fireEvent.keyDown(head, { key: 'a' })
    fireEvent.keyDown(fool, { key: ' ' })
    expect(onSpot.mock.calls).toEqual([['face'], ['face']])
    expect(onCard.mock.calls).toEqual([[1]])
  })

  it('loses no letter when it cuts words', () => {
    const text = 'Look  at\nhis head. '
    expect(wordsIn(text).join('')).toBe(text)
  })
})

describe('turning a card', () => {
  type Table = Parameters<typeof useOpening>[0]
  const open = (from: Table, calm = false) =>
    renderHook((state: Table) => useOpening(state, calm), { initialProps: from })

  it('lets the picture come up and be looked at before any words', () => {
    const { result, rerender } = open({ step: 'turn', turned: 0 })
    expect(result.current.opening).toBeNull()
    rerender({ step: 'read', turned: 1 })
    expect(result.current.opening).toBe('over')
    act(() => result.current.drawn())
    expect(result.current.opening).toBe('look')
    wait(1600)
    expect(result.current.opening).toBeNull()
  })

  it('goes on for someone who presses, and when a picture never comes', () => {
    const pressed = open({ step: 'turn', turned: 1 })
    pressed.rerender({ step: 'read', turned: 2 })
    act(() => pressed.result.current.goOn())
    expect(pressed.result.current).toMatchObject({ opening: 'over', hurried: true })
    act(() => pressed.result.current.drawn())
    act(() => pressed.result.current.goOn())
    expect(pressed.result.current.opening).toBeNull()

    const stuck = open({ step: 'turn', turned: 0 })
    stuck.rerender({ step: 'read', turned: 1 })
    wait(8100)
    expect(stuck.result.current.opening).toBeNull()
  })

  it('does not replay a card that is already open, or move for someone who asked for calm', () => {
    expect(open({ step: 'read', turned: 2 }).result.current.opening).toBeNull()
    const calm = open({ step: 'turn', turned: 0 }, true)
    calm.rerender({ step: 'read', turned: 1 })
    expect(calm.result.current.opening).toBeNull()
  })
})

describe('the button to the next card', () => {
  it('says what a person would say next, for every place a card can have', () => {
    const words = (question: string, count: 1 | 2 | 3) =>
      seatsFor(question, count).map((_, at) => nextWords(seatsFor(question, count), at).en)
    expect(words(QUESTION, 3)).toEqual(['And if I look?', 'So what tips it?', 'So, stay or look?'])
    expect(words(QUESTION, 1)).toEqual(['So, what does that mean?'])
    for (const question of ['Does she miss me?', 'What now?', 'How do I fix my money?', '']) {
      expect(words(question, 3)).not.toContain('Next card')
    }
  })
})
