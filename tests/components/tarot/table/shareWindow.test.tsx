import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DRAWN, QUESTION } from '../../../fixtures/tarotTable'

const session = vi.hoisted(() => ({ name: null as string | null, saved: null as string | null }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { name: session.name } }, status: 'authenticated' }),
}))
const profile = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', () => ({ apiFetch: profile }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))
const draw = vi.hoisted(() => vi.fn())
vi.mock('@/components/tarot/table/drawSharePicture', async (original) => ({
  ...(await original<typeof import('@/components/tarot/table/drawSharePicture')>()),
  makeSharePicture: draw,
}))

import { lineWithoutName } from '@/components/tarot/table/callerNames'
import { SharePicture, type SharePictureProps } from '@/components/tarot/table/SharePicture'
import { balanced, fitLine, quoted } from '@/components/tarot/table/drawSharePicture'

const PNG = new Blob(['png'], { type: 'image/png' })
const LINES = ['That’s a lot to carry.', 'Head up, feet on the rock.', 'One lantern, a few steps.']
const CARDS = DRAWN.map((drawn, i) => ({
  ...drawn,
  lines: [LINES[i], 'A few steps is enough light'],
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
  Object.assign(session, { name: null, saved: null })
  profile.mockReset()
  profile.mockImplementation(async () => Response.json({ user: { name: session.saved } }))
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

  it('never saves the picture before the last choice: the button waits for the new one', async () => {
    const saved = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await open()
    const button = () => screen.getByRole('button', { name: /Save picture/ })
    let done: (png: Blob) => void = () => {}
    draw.mockImplementation(() => new Promise((resolve) => (done = resolve)))
    fireEvent.click(screen.getByRole('button', { name: 'Story' }))
    fireEvent.click(button())
    expect(saved).not.toHaveBeenCalled()
    await act(async () => done(PNG))
    fireEvent.click(button())
    expect(saved).toHaveBeenCalledTimes(1)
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
    expect(screen.queryByRole('button', { name: /^(?:Save picture|Share)$/ })).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})

describe('the line on the picture', () => {
  it('never carries the name of the person who is signed in', async () => {
    session.name = 'Maya Lopez'
    await open({ cards: [{ ...DRAWN[0], lines: ['Maya, put it down', 'A few steps is enough'] }] })
    expect(drawn().line).toBe('Put it down')
  })

  it('nor the name saved in the account, which is the one the reader hears', async () => {
    Object.assign(session, { name: 'Daniel Kim', saved: 'Maya' })
    await open({ cards: [{ ...DRAWN[0], lines: ['Maya, you already know', 'Daniel is next'] }] })
    expect(profile.mock.calls[0][0]).toBe('/api/me/profile')
    for (const [picture] of draw.mock.calls) expect(picture.line).not.toMatch(/maya|daniel/i)
    expect(drawn().line).toBe('You already know')
  })

  it('draws nothing before it knows the names, and only the card when it cannot know', async () => {
    let answer: (res: Response) => void = () => {}
    profile.mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    await open({ cards: [{ ...DRAWN[0], lines: ['Maya, you already know'] }] })
    expect(draw).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('Drawing it now.')
    await act(async () => answer(new Response('{}', { status: 500 })))
    expect(drawn()).toMatchObject({ line: 'Ten of Wands', cardName: '' })
  })

  it.each([
    ['Rest now, Maya', ['maya'], 'Rest now'],
    ['Maya’s next step', ['Maya Lopez'], 'Your next step'],
    ['A lamp for Maya', ['Maya Lopez'], 'The Fool'],
    ['You will be fine', ['Will Smith'], 'You will be fine'],
    ['An open door', ['Ann Lee'], 'An open door'],
    ['민지님의 다음 걸음', ['김민지'], '다음 걸음'],
    ['한 걸음이면 돼요', ['김민지'], '한 걸음이면 돼요'],
    ['Daniel, look at Maya', ['Daniel Kim', 'Maya'], 'The Fool'],
    ['A few steps', [], 'A few steps'],
  ])('%s, for %s', (line, names, shown) => {
    expect(lineWithoutName([line], names, 'The Fool')).toBe(shown)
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
