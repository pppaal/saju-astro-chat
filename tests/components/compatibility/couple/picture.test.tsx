import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const drawPicture = vi.hoisted(() => vi.fn())
vi.mock('@/lib/compatibility/couplePicture/draw', () => ({ drawPicture }))
const trackFunnel = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel }))

import { PicturePart } from '@/components/compatibility/couple/PicturePart'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { CRUSH, DATING, FRIENDS } from './fixtures'

let comeNear: () => void
/** Shows the part and scrolls to it. */
async function show(report: CoupleReport = DATING) {
  render(<PicturePart report={report} locale="en" />)
  await act(async () => comeNear())
}
const drawn = () => drawPicture.mock.calls.map(([format, text]) => ({ format, ...text }))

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
  let made = 0
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:picture-${++made}`)
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the picture to share', () => {
  it('is drawn when the visitor comes near it, without names', async () => {
    render(<PicturePart report={DATING} locale="en" />)
    expect(drawPicture).not.toHaveBeenCalled()
    await act(async () => comeNear())
    expect(drawn()).toHaveLength(1)
    expect(drawn()[0].format).toBe('story')
    expect(JSON.stringify(drawn()[0])).not.toMatch(/Maya|Ethan/)
    const picture = screen.getByRole<HTMLImageElement>('img')
    expect(picture.src).toBe('blob:picture-1')
    expect(picture.alt).not.toMatch(/Maya|Ethan/)
  })

  it('puts the first names on it only after a tick, and says what that means', async () => {
    await show()
    const names = screen.getByLabelText(/Put our first names on it/)
    expect(screen.getByText('Only if you’re both fine with it.')).toBeTruthy()
    await act(async () => {
      fireEvent.click(names)
    })
    expect(JSON.stringify(drawn().at(-1))).toMatch(/Ethan/)
  })

  it('comes as a story and as a post', async () => {
    await show()
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Post'))
    })
    expect(drawn().map(({ format }) => format)).toEqual(['story', 'post'])
  })

  it('never offers names for a crush, or when there are none', async () => {
    for (const report of [CRUSH, FRIENDS]) {
      await show(report)
      expect(screen.queryByRole('checkbox')).toBeNull()
      cleanup()
    }
    expect(JSON.stringify(drawn())).not.toContain('Maya')
  })

  it('is saved under a name without people in it, and counted as before', async () => {
    await show()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Save the picture' }))
    const [link] = click.mock.contexts as HTMLAnchorElement[]
    expect(link.download).toBe('destinypal-flower-mountain-story.png')
    expect(trackFunnel).toHaveBeenCalledWith('compat_free.share_image')
  })

  it('goes through the phone’s own sheet where that takes pictures', async () => {
    const share = vi.fn(async (_data: ShareData) => {})
    vi.stubGlobal('navigator', { ...window.navigator, share, canShare: () => true })
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    await show()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Share the picture' }))
    })
    expect(share.mock.calls[0][0].files?.[0].type).toBe('image/png')
    expect(trackFunnel).toHaveBeenCalledWith('compat_free.share_image')
  })

  it('says so when the phone can’t draw', async () => {
    drawPicture.mockRejectedValue(new Error('no canvas'))
    await show()
    expect(screen.getByRole('status').textContent).toContain('A screenshot of the top')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
