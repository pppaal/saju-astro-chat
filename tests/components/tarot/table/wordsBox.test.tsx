import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WordsBox } from '@/components/tarot/table/WordsBox'

const PARTS = [{ pieces: [{ text: 'You can put it down.' }] }]

function show() {
  render(
    <WordsBox title="Put it down" parts={PARTS} fresh={false} lang="en" readerLang="en" calm>
      <button type="button">Next card</button>
    </WordsBox>
  )
  const box = document.querySelector<HTMLElement>('[aria-live]')
  if (!box) throw new Error('no box')
  return box
}

let height = 300
const scrollBy = vi.fn()
const scrollTo = vi.fn()
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => height)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200)
  Object.assign(HTMLElement.prototype, { scrollBy, scrollTo })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('text that is longer than its box', () => {
  it('has the arrow among the buttons, never on top of the words', () => {
    height = 300
    const box = show()
    const down = screen.getByRole('button', { name: 'Read further down' })
    expect(down.parentElement).toBe(screen.getByRole('button', { name: 'Next card' }).parentElement)
    expect(box.contains(down)).toBe(false)
    fireEvent.click(down)
    expect(scrollBy).toHaveBeenCalledWith({ top: 150, behavior: 'auto' })
  })

  it('turns the arrow round at the end, so a last tap never lands on the next card', () => {
    height = 300
    const box = show()
    box.scrollTop = 100
    fireEvent.scroll(box)
    expect(screen.queryByRole('button', { name: 'Read further down' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the first line' }))
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
  })

  it('has no arrow when everything fits', () => {
    height = 200
    show()
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })
})

// 여는 말이 상자보다 길면 첫 카드의 말은 그 밑에 있다. 상자 200px, 여는 말 400px, 카드의 말은 416px 부터.
describe('an opening that is longer than its box', () => {
  const OPENING = 'You asked if you should stay. '.repeat(20)
  beforeEach(() => {
    vi.useFakeTimers()
    height = 520
    scrollTo.mockClear()
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
      this: HTMLElement
    ) {
      return this.hasAttribute('data-part') ? 416 : 0
    })
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(80)
  })
  afterEach(() => vi.useRealTimers())

  interface Now {
    readonly here?: boolean
    readonly fresh?: boolean
    readonly calm?: boolean
  }
  const box = ({ here = true, fresh = true, calm = false }: Now) => (
    <WordsBox
      before={OPENING}
      parts={here ? PARTS : []}
      waiting={!here && <p>Let me look at this one.</p>}
      fresh={fresh}
      lang="en"
      readerLang="en"
      calm={calm}
    >
      <button type="button">Next card</button>
    </WordsBox>
  )
  const names = () => screen.queryAllByRole('button').map((b) => b.textContent)
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const scrollBoxTo = (el: HTMLElement, top: number) => {
    el.scrollTop = top
    fireEvent.scroll(el)
  }
  const boxOf = () => document.querySelector<HTMLElement>('[aria-live]') as HTMLElement

  it('says that it goes on while the card is still being written, and stays where it was read', () => {
    const { rerender } = render(box({ here: false }))
    const before = boxOf()
    expect(names()).toEqual(['Go on'])
    scrollBoxTo(before, 160)
    rerender(box({}))
    expect(boxOf()).toBe(before)
    expect(before.scrollTop).toBe(160)
    expect(names()).toContain('Go on')
  })

  it('goes down a page at a time, and says the card’s words only where they can be seen', () => {
    render(box({}))
    wait(500)
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }))
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 160, behavior: 'smooth' })
    scrollBoxTo(boxOf(), 160)
    wait(5000)
    expect(names()).toEqual(['Show it all', 'Go on'])
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }))
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 320, behavior: 'smooth' })
    scrollBoxTo(boxOf(), 320)
    expect(names()).toEqual(['Show it all at once'])
    wait(2000)
    expect(names()[0]).toBe('Next card')
  })

  it.each([
    ['asked for less motion', true],
    ['pressed "Show it all"', false],
  ])('offers the next card only after this one was on the screen, to someone who %s', (_, calm) => {
    render(box({ calm }))
    wait(500)
    if (!calm) fireEvent.click(screen.getByRole('button', { name: 'Show it all' }))
    expect(names()).toEqual(['Go on'])
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }))
    scrollBoxTo(boxOf(), 160)
    expect(names()).toEqual(['Go on'])
    scrollBoxTo(boxOf(), 320)
    expect(names()[0]).toBe('Next card')
  })

  it('does not hold up someone who has heard this card', () => {
    render(box({ fresh: false }))
    expect(names()[0]).toBe('Next card')
  })
})
