import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const drawPicture = vi.hoisted(() => vi.fn())
vi.mock('@/lib/compatibility/couplePicture/draw', () => ({ drawPicture }))
const trackFunnel = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel }))

import { ArgumentPicture } from '@/components/compatibility/couple/ArgumentPicture'
import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { argumentPictureText } from '@/lib/compatibility/couplePicture/text'
import { DATING } from './fixtures'

const { saying, hearing, question, from } = COUPLE_WORDS.en.argumentPicture
const TEXT = argumentPictureText(DATING, {
  locale: 'en',
  saying,
  hearing,
  question,
  from,
  site: 'example.com',
})!

const onOther = vi.fn()
let comeNear: () => void
async function show() {
  render(<ArgumentPicture text={TEXT} locale="en" onOther={onOther} />)
  await act(async () => comeNear())
}

beforeEach(() => {
  drawPicture.mockReset().mockImplementation(async () => new Blob(['png'], { type: 'image/png' }))
  trackFunnel.mockClear()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(seen: (entries: { isIntersecting: boolean }[]) => void) {
        comeNear = () => seen([{ isIntersecting: true }])
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:picture')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the picture of the argument on the page', () => {
  it('is drawn as a post when the visitor comes near, and turns into a story', async () => {
    render(<ArgumentPicture text={TEXT} locale="en" onOther={onOther} />)
    expect(drawPicture).not.toHaveBeenCalled()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /this picture/ }).disabled).toBe(
      true
    )
    await act(async () => comeNear())
    expect(drawPicture.mock.calls[0].slice(0, 2)).toEqual(['post', TEXT])
    const { alt } = screen.getByRole<HTMLImageElement>('img')
    expect(alt).toContain('It’s fine.')
    expect(alt).toContain('Guess what you did.')
    expect(alt).not.toMatch(/Maya|Ethan|\d/)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Make it story size' }))
    })
    expect(drawPicture.mock.calls.at(-1)?.[0]).toBe('story')
  })

  it('goes through the phone’s own sheet, without a link or a name', async () => {
    const share = vi.fn(async (_data: ShareData) => {})
    vi.stubGlobal('navigator', { ...window.navigator, share, canShare: () => true })
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    await show()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Share this picture' }))
    })
    const [data] = share.mock.calls[0]
    expect(Object.keys(data)).toEqual(['files'])
    expect(data.files?.[0].name).toBe('destinypal-argument-post.png')
    expect(trackFunnel).toHaveBeenCalledWith('compat_free.share_image')
  })

  it('is saved elsewhere, and says so when the phone can’t draw', async () => {
    await show()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Save this picture' }))
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      'destinypal-argument-post.png'
    )
    cleanup()
    drawPicture.mockRejectedValue(new Error('no canvas'))
    await show()
    expect(screen.getByRole('status').textContent).toContain('A screenshot of this part works')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
