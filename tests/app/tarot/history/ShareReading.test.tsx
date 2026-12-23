import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SavedTarotReading } from '@/app/tarot/history/historyClientUtils'
import ShareReading from '@/app/tarot/history/ShareReading'
import { Toasts } from '@/components/site/Toast'
import { ToastProvider } from '@/components/ui/Toast'
import type { PictureContent } from '@/lib/tarot/readingPicture'

const { apiFetch, drawReading } = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  drawReading: vi.fn(),
}))
vi.mock('@/lib/api', () => ({ apiFetch }))
vi.mock('next-auth/react', () => ({ useSession: vi.fn() }))
vi.mock('@/lib/tarot/readingPicture', async (original) => ({
  ...(await original<typeof import('@/lib/tarot/readingPicture')>()),
  drawReading,
}))

const reading: SavedTarotReading = {
  id: 'a',
  timestamp: Date.UTC(2026, 11, 4),
  question: 'Will Sam call me back?',
  spread: { title: 'Two Cards', cardCount: 2 },
  cards: [
    { name: 'Six of Cups', isReversed: true, position: 'Now' },
    { name: 'The Star', isReversed: false, position: 'Next' },
  ],
  interpretation: {
    overallMessage: 'Maya, this is about trust. Give it one quiet week.',
    guidance: '',
    cardInsights: [],
  },
  categoryId: 'love',
  spreadId: 'two',
}

const onClose = vi.fn()
const open = (locale: 'en' | 'ko' = 'en', over: Partial<SavedTarotReading> = {}) =>
  render(
    <ToastProvider>
      <ShareReading reading={{ ...reading, ...over }} locale={locale} onClose={onClose} />
      <Toasts locale={locale} />
    </ToastProvider>
  )
const lastPicture = () => drawReading.mock.calls.at(-1)?.[0] as PictureContent
const lastLink = () => JSON.parse(apiFetch.mock.calls.at(-1)?.[1].body)
const picture = () => screen.findByRole('img', { name: /^The picture to share/ })

beforeEach(() => {
  vi.mocked(useSession).mockReturnValue({
    data: { user: { name: 'Maya Lopez' }, expires: '2099-01-01' },
    status: 'authenticated',
    update: vi.fn(),
  })
  drawReading.mockResolvedValue(new Blob(['png'], { type: 'image/png' }))
  apiFetch.mockResolvedValue({
    ok: true,
    json: async () => ({ data: { url: 'https://example.com/r/abc' } }),
  })
  URL.createObjectURL = vi.fn(() => 'blob:picture')
  URL.revokeObjectURL = vi.fn()
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('sharing a saved reading', () => {
  it('keeps the name off, and the question too until the box is ticked', async () => {
    open()
    await picture()
    expect(lastPicture()).toMatchObject({
      spread: 'Two Cards',
      line: 'Give it one quiet week.',
      names: 'Six of Cups (reversed) · The Star',
      question: undefined,
      shape: 'post',
    })
    expect(JSON.stringify(lastPicture())).not.toMatch(/Maya|Sam/)

    fireEvent.click(screen.getByRole('checkbox', { name: 'Show my question' }))
    await waitFor(() => expect(lastPicture().question).toBe('Will Sam call me back?'))
    fireEvent.change(screen.getByRole('combobox', { name: 'Size' }), { target: { value: 'story' } })
    await waitFor(() => expect(lastPicture().shape).toBe('story'))
  })

  it('has no box to tick when no question was asked', async () => {
    open('en', { question: 'Two Cards' })
    await picture()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('shares the picture where the device can, and saves it where it can’t', async () => {
    const share = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { ...navigator, share, canShare: () => true })
    open()
    await picture()
    fireEvent.click(screen.getByRole('button', { name: 'Share the picture' }))
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    const [{ files }] = share.mock.calls[0] as unknown as [{ files: File[] }]
    expect(files[0].type).toBe('image/png')
    expect(screen.getByRole('button', { name: 'Save the picture' })).toBeEnabled()
    cleanup()

    vi.stubGlobal('navigator', { ...navigator, share: undefined, canShare: undefined })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    open()
    await picture()
    expect(screen.queryByRole('button', { name: 'Share the picture' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Save the picture' }))
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('makes a link without the question, and copies it', async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } })
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Share a link' }))
    expect(await screen.findByText('Link copied')).toBeVisible()
    expect(writeText).toHaveBeenCalledWith('https://example.com/r/abc')
    expect(apiFetch.mock.calls[0][0]).toBe('/api/tarot/share')
    expect(lastLink()).toEqual({
      isKo: false,
      question: 'Two Cards',
      spreadTitle: 'Two Cards',
      cards: [
        {
          name: 'Six of Cups',
          image: expect.stringMatching(/^\/images\/tarot\//),
          isReversed: true,
        },
        { name: 'The Star', image: expect.stringMatching(/^\/images\/tarot\//), isReversed: false },
      ],
      keyMessage: 'Give it one quiet week.',
    })

    fireEvent.click(screen.getByRole('checkbox', { name: 'Show my question' }))
    fireEvent.click(screen.getByRole('button', { name: 'Share a link' }))
    await waitFor(() => expect(lastLink().question).toBe('Will Sam call me back?'))
  })

  it('shows the link when it can neither be shared nor copied', async () => {
    const refuse = vi.fn(async () => {
      throw new DOMException('no', 'NotAllowedError')
    })
    vi.stubGlobal('navigator', { ...navigator, share: refuse, clipboard: { writeText: refuse } })
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Share a link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Here is your link: https://example.com/r/abc'
    )
  })

  it('stays quiet when the visitor closes the share sheet of the phone', async () => {
    const closed = vi.fn(async () => {
      throw new DOMException('closed', 'AbortError')
    })
    const writeText = vi.fn()
    vi.stubGlobal('navigator', { ...navigator, share: closed, clipboard: { writeText } })
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Share a link' }))
    await waitFor(() => expect(closed).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Share a link' })).toBeEnabled())
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says so when there is no link and no picture', async () => {
    drawReading.mockResolvedValue(null)
    apiFetch.mockResolvedValue({ ok: false, status: 500 })
    open()
    expect(
      await screen.findByText('The picture can’t be made in this browser. A screenshot works too.')
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save the picture' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Share a link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The link wasn’t made.')
  })

  it('speaks Korean when the site does', async () => {
    open('ko')
    expect(await screen.findByRole('dialog', { name: '이 리딩 공유하기' })).toBeVisible()
    await waitFor(() => expect(lastPicture().names).toBe('컵 6 (역방향) · 별'))
  })
})
