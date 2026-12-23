import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DRAWN, QUESTION, READING_JSON } from '../../../fixtures/tarotTable'

const session = vi.hoisted(() => ({ name: null as string | null }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { name: session.name } }, status: 'authenticated' }),
}))
vi.mock('@/components/tarot/table/fonts', () => {
  const font = { variable: 'v', style: { fontFamily: 'serif' } }
  return { inkSerif: font, inkSans: font }
})
const draw = vi.hoisted(() => vi.fn())
vi.mock('@/components/tarot/table/sharePicture', async (original) => ({
  ...(await original<typeof import('@/components/tarot/table/sharePicture')>()),
  makeSharePicture: draw,
}))

import {
  lineWithoutName,
  SharePicture,
  type SharePictureProps,
} from '@/components/tarot/table/SharePicture'
import { balanced, fitLine, quoted } from '@/components/tarot/table/sharePicture'

const PNG = new Blob(['png'], { type: 'image/png' })
const CARDS = DRAWN.map((drawn, i) => ({
  ...drawn,
  lines: [READING_JSON.cards[i].title, READING_JSON.hook],
}))
const drawn = () => draw.mock.lastCall?.[0]

async function open(over: Partial<SharePictureProps> = {}) {
  const onClose = vi.fn()
  await act(async () => {
    render(<SharePicture cards={CARDS} question={QUESTION} lang="en" onClose={onClose} {...over} />)
  })
  return onClose
}

beforeEach(() => {
  session.name = null
  draw.mockReset().mockResolvedValue(PNG)
  Object.assign(URL, { createObjectURL: () => 'blob:picture', revokeObjectURL: () => {} })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the picture to share', () => {
  it('leaves the question off until it is switched on', async () => {
    await open()
    expect(drawn()).toMatchObject({ line: 'That’s a lot to carry', question: null })
    expect(JSON.stringify(drawn())).not.toContain(QUESTION)
    expect(document.body.textContent).toContain('Your question stays off the picture')
    const asks = screen.getByRole('switch', { name: 'Show my question' }) as HTMLInputElement
    expect(asks.checked).toBe(false)
    await act(async () => fireEvent.click(asks))
    expect(drawn().question).toBe(QUESTION)
    expect(
      screen.getByRole('img', { name: new RegExp(`${QUESTION.replace('?', '\\?')}$`) })
    ).toBeTruthy()
  })

  it('redraws for another card, colour or shape', async () => {
    await open()
    for (const name of ['The Hermit, reversed', 'Night', 'Story']) {
      await act(async () => fireEvent.click(screen.getByRole('button', { name })))
    }
    expect(drawn()).toMatchObject({
      cardName: 'The Hermit, reversed',
      isReversed: true,
      line: 'One lantern, a few steps',
      tone: 'night',
      shape: 'story',
    })
  })

  it('has no question at all for the card of the day', async () => {
    await open({ cards: [CARDS[1]], question: undefined })
    expect(screen.queryByRole('switch')).toBeNull()
    expect(drawn()).toMatchObject({ label: 'My card for today', question: null })
  })

  it('shares the file where the phone can, and saves it where it cannot', async () => {
    const saved: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      saved.push(this.download)
    })
    await open()
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Save picture' }))
    expect(saved).toEqual(['my-card.png'])
    expect(screen.getByRole('status').textContent).toContain('Saved.')
    cleanup()

    const share = vi.fn(async (_: ShareData) => {})
    vi.stubGlobal('navigator', { ...navigator, canShare: () => true, share })
    await open()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Share' })))
    const sent = share.mock.calls[0][0]
    expect(Object.keys(sent)).toEqual(['files'])
    expect(sent.files?.[0].name).toBe('my-card.png')
  })

  it('admits it when this device cannot draw, and closes on Escape', async () => {
    draw.mockResolvedValue(null)
    const onClose = await open()
    expect(screen.getByRole('status').textContent).toContain('Take a screenshot instead.')
    // 눌러도 아무 일이 없지만, 글쇠로는 지나갈 수 있다.
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click')
    const save = screen.getByRole('button', { name: 'Save picture' })
    expect(save.getAttribute('aria-disabled')).toBe('true')
    expect(save).toHaveProperty('disabled', false)
    fireEvent.click(save)
    expect(download).not.toHaveBeenCalled()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})

describe('the line on the picture', () => {
  it('never carries the name of the person who is signed in', async () => {
    session.name = 'Maya Lopez'
    await open({ cards: [{ ...DRAWN[0], lines: ['Maya, put it down', 'A few steps is enough'] }] })
    expect(drawn().line).toBe('A few steps is enough')
  })

  it.each([
    ['Rest now, Maya', 'maya', 'The Fool'],
    ['Maya’s next step', 'Maya Lopez', 'The Fool'],
    ['You will be fine', 'Will Smith', 'You will be fine'],
    ['An open door', 'Ann Lee', 'An open door'],
    ['민지님의 다음 걸음', '김민지', 'The Fool'],
    ['한 걸음이면 돼요', '김민지', '한 걸음이면 돼요'],
    ['A few steps', null, 'A few steps'],
  ])('%s, for %s', (line, name, shown) => {
    expect(lineWithoutName([line], name, 'The Fool')).toBe(shown)
  })

  /** 글자 하나의 폭이 글씨 크기의 절반인 글꼴. */
  const measure = (text: string, size: number) => text.length * size * 0.5

  it('breaks into even lines and shrinks only as far as it has to', () => {
    const words = 'A few steps is enough light'.split(' ')
    expect(balanced(words, 2, (t) => t.length)).toEqual(['A few steps is', 'enough light'])
    expect(fitLine('Rest', 104, 912, measure)).toEqual({ size: 104, lines: ['Rest'] })
    const long = fitLine('You do not have to decide the whole mountain today', 104, 912, measure)
    expect(long.lines.every((line) => measure(line, long.size) <= 912)).toBe(true)
    expect(long.size).toBeGreaterThan(60)
  })

  it('cuts a long question at a word', () => {
    expect(quoted('Should I stay?', () => true)).toBe('“Should I stay?”')
    expect(quoted('Should I stay in this job', (t) => t.length < 18)).toBe('“Should I stay…”')
  })
})
