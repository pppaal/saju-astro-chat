/**
 * 공유 그림엔 켜지 않는 한 질문도 이름도 없다 — 그림, 스토리, 함께 보내는 말, 공개 링크 모두.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  buildShareDataFromReading,
  buildShareDataFromSavedReading,
} from '@/components/tarot/shareCardData'
import { ShareTarotButton } from '@/components/tarot/ShareTarotButton'
import type {
  InterpretationResult,
  ReadingResponse,
} from '@/app/tarot/[categoryName]/[spreadId]/types'

let userName: string | null = null
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: userName ? { user: { name: userName } } : null }),
}))

const apiFetch = vi.fn()
vi.mock('@/lib/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }))
vi.mock('@/lib/share/qr', () => ({ makeShareQr: async () => undefined }))

/** 캡처될 때 그림에 적혀 있던 글 — 정사각(1080×1080)과 스토리(1080×1920). */
const pictures: { text: string; height: number }[] = []
vi.mock('html-to-image', () => ({
  toBlob: async (node: HTMLElement, opts: { height: number }) => {
    pictures.push({ text: node.textContent ?? '', height: opts.height })
    return new Blob(['x'], { type: 'image/png' })
  },
}))

const QUESTION = 'Will he reach out before the new year?'
const READING = "I lean yes, Maya, I think he reaches out. Maya's part is to wait."
const reading = {
  spread: { id: 'three-card', title: '3-Card Reading', titleKo: '쓰리 카드' },
  drawnCards: [
    { card: { image: '/images/tarot/17-star.webp', name: 'The Star' }, isReversed: false },
  ],
} as unknown as ReadingResponse
const interpretation = {
  overall_message: READING,
  hook: 'A hello may come before an answer does',
} as unknown as InterpretationResult
const fromReading = (question = QUESTION) =>
  buildShareDataFromReading(reading, interpretation, question, false)

const share = vi.fn(async (_data: ShareData) => undefined)
const square = () => pictures.filter((p) => p.height === 1080)
const lastBody = () => JSON.parse(apiFetch.mock.calls.at(-1)?.[1].body)

async function openPreview(data = fromReading()) {
  render(<ShareTarotButton data={data} language="en" body={READING} />)
  fireEvent.click(screen.getByRole('button', { name: 'Share result' }))
  await screen.findByAltText('Share card preview')
}

beforeEach(() => {
  pictures.length = 0
  share.mockClear()
  apiFetch.mockReset()
  apiFetch.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ data: { url: 'https://destinypal.com/r/abc' } }),
  })
  userName = 'Maya Lopez'
  vi.stubGlobal(
    'Image',
    class {
      onload?: () => void
      set src(_: string) {
        this.onload?.()
      }
    }
  )
  URL.createObjectURL = vi.fn(() => `blob:${pictures.length}`)
  URL.revokeObjectURL = vi.fn()
  Object.assign(navigator, { share, canShare: () => true })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('공유 그림 — 켜지 않으면 질문도 이름도 없다', () => {
  it('그림에는 카드와 리딩 문장만', async () => {
    await openPreview()
    const { text } = square()[0]
    expect(text).toContain('A hello may come before an answer does')
    expect(text).toContain('I lean yes, I think he reaches out')
    expect(text).not.toContain(QUESTION)
    expect(text).not.toContain('Maya')
    // 스프레드 이름은 아래 한 번만.
    expect(text.split('3-Card Reading')).toHaveLength(2)
  })

  it('저장된 기록에서 만든 그림도 같다', async () => {
    await openPreview(
      buildShareDataFromSavedReading(
        {
          question: QUESTION,
          spread: { title: '3-Card Reading' },
          cards: [{ name: 'The Star', isReversed: false }],
          interpretation: { overallMessage: READING },
        },
        false
      )
    )
    expect(square()[0].text).toContain('I lean yes, I think he reaches out.')
    expect(square()[0].text).not.toContain(QUESTION)
    expect(square()[0].text).not.toContain('Maya')
  })

  it('그림과 함께 보내는 말에도 없다', async () => {
    await openPreview()
    fireEvent.click(screen.getByRole('button', { name: 'Share image' }))
    await waitFor(() => expect(share).toHaveBeenCalled())
    expect(share.mock.calls[0][0].text).toBe('A hello may come before an answer does')
  })

  it('공개 링크에도 없다', async () => {
    await openPreview()
    fireEvent.click(screen.getByRole('button', { name: 'Share link' }))
    await waitFor(() => expect(share).toHaveBeenCalled())
    expect(lastBody()).toMatchObject({
      question: '3-Card Reading',
      body: 'I lean yes, I think he reaches out. Your part is to wait.',
    })
  })
})

describe('켜면 보인다', () => {
  it('Show my question — 그림과 링크에 질문이 들어가고, 스토리에는 여전히 없다', async () => {
    await openPreview()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show my question' }))
    await waitFor(() => expect(square()).toHaveLength(2))
    expect(square()[1].text).toContain(QUESTION)
    expect(square()[1].text).not.toContain('Maya')

    fireEvent.click(await screen.findByRole('button', { name: 'Share link' }))
    await waitFor(() => expect(apiFetch).toHaveBeenCalled())
    expect(lastBody().question).toBe(QUESTION)

    fireEvent.click(screen.getByRole('button', { name: 'Story size (9:16)' }))
    await screen.findByRole('dialog', { name: 'Story image preview' })
    expect(pictures.at(-1)?.height).toBe(1920)
    expect(pictures.at(-1)?.text).not.toContain(QUESTION)
  })

  it('Show my name — 그림에만 이름이 들어간다', async () => {
    await openPreview()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show my name' }))
    await waitFor(() => expect(square()).toHaveLength(2))
    expect(square()[1].text).toContain('I lean yes, Maya, I think he reaches out')
    expect(square()[1].text).not.toContain(QUESTION)

    fireEvent.click(await screen.findByRole('button', { name: 'Share link' }))
    await waitFor(() => expect(apiFetch).toHaveBeenCalled())
    expect(JSON.stringify(lastBody())).not.toContain('Maya')
  })

  it('닫았다 다시 열면 꺼져 있다', async () => {
    await openPreview()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show my question' }))
    await waitFor(() => expect(square()).toHaveLength(2))
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Share result' }))
    await screen.findByAltText('Share card preview')
    expect(square().at(-1)?.text).not.toContain(QUESTION)
    expect(screen.getByRole('checkbox', { name: 'Show my question' })).not.toBeChecked()
  })

  it('숨긴 것이 없으면 스위치도 없다 — 질문 없는 리딩, 이름이 안 나온 리딩', async () => {
    userName = null
    await openPreview(fromReading(''))
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
})
