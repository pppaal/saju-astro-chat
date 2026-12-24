/**
 * /admin/social — 숏폼 영상 키트 패널: 바이오 링크, 날짜 버튼(최근 7일), 영상 다운로드(만든 릴스는
 * Blob 링크, 없으면 즉석 렌더 POST → 파일 저장), 틱톡 캡션·쇼츠 제목 복사, 이상한 응답에도 안 깨짐.
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import ShortVideoKitPanel from '@/app/admin/social/ShortVideoKitPanel'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const ITEM_BASE = {
  date: '2026-12-10',
  category: 'saju',
  angle: 'A',
  status: 'approved',
  beats: null,
  beatsSource: null,
  instagramPublished: false,
  copy: {
    tiktokCaption:
      'Hook line\n\nBody.\n\n#koreanastrology #saju #astrology\n\nfree reading: link in bio',
    hashtags: ['#koreanastrology', '#saju', '#astrology'],
    shortsTitle: 'Hook line #Shorts',
    shortsDescription:
      'Body.\n\nfree reading: link on our channel page\n\n#koreanastrology #saju #astrology',
  },
}

const KIT = {
  date: '2026-12-10',
  today: '2026-12-10',
  days: [
    '2026-12-10',
    '2026-12-09',
    '2026-12-08',
    '2026-12-07',
    '2026-12-06',
    '2026-12-05',
    '2026-12-04',
  ],
  bioLinks: {
    tiktok: 'https://destinypal.com/free?utm_source=tiktok&utm_medium=bio',
    youtube: 'https://destinypal.com/free?utm_source=youtube&utm_medium=bio',
  },
  items: [
    {
      ...ITEM_BASE,
      draftId: 'stored-1',
      hook: 'Stored reel hook',
      storedVideo: {
        url: 'https://x.public.blob.vercel-storage.com/a.mp4',
        downloadUrl: 'https://x.public.blob.vercel-storage.com/a.mp4?download=1',
        kind: 'kinetic',
      },
      renderKind: 'kinetic',
      fileName: 'destinypal-2026-12-10-saju-a-stored1.mp4',
    },
    {
      ...ITEM_BASE,
      draftId: 'fresh-1',
      hook: 'Fresh draft hook',
      storedVideo: null,
      renderKind: 'kinetic',
      beats: [
        { text: 'Fresh draft hook', seconds: 2 },
        { text: 'free reading — link in bio', seconds: 1.6 },
      ],
      beatsSource: 'derived',
      fileName: 'destinypal-2026-12-10-saju-b-fresh1.mp4',
    },
  ],
}

function serve(kit: unknown, renderResponse?: () => unknown) {
  mockFetch.mockImplementation(async (url: string, init?: RequestInit) => {
    if (String(url).startsWith('/api/admin/social/shortkit/render') && renderResponse) {
      return renderResponse()
    }
    return { ok: true, status: 200, json: async () => ({ data: kit }) }
  })
}

describe('ShortVideoKitPanel', () => {
  const createObjectURL = vi.fn(() => 'blob:local-1')
  const revokeObjectURL = vi.fn()
  let clickSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mockFetch.mockReset()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn(async () => undefined) },
      configurable: true,
    })
  })
  afterEach(() => {
    clickSpy.mockRestore()
  })

  it('shows the bio links, the 7 day buttons and both items with their copy', async () => {
    serve(KIT)
    render(<ShortVideoKitPanel />)
    expect(await screen.findByText(KIT.bioLinks.tiktok)).toBeInTheDocument()
    expect(screen.getByText(KIT.bioLinks.youtube)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '오늘 12-10' })).toBeInTheDocument()
    expect(screen.getAllByTestId('short-video-kit-item')).toHaveLength(2)
    // 만든 릴스는 Blob 다운로드 링크
    const link = screen.getByRole('link', { name: /영상 다운로드/ })
    expect(link).toHaveAttribute('href', KIT.items[0].storedVideo!.downloadUrl)
    expect(screen.getAllByDisplayValue(/free reading: link in bio$/).length).toBe(2)
    expect(screen.getAllByDisplayValue('Hook line #Shorts').length).toBe(2)
  })

  it('copies the TikTok caption to the clipboard', async () => {
    serve(KIT)
    render(<ShortVideoKitPanel />)
    await screen.findAllByTestId('short-video-kit-item')
    fireEvent.click(screen.getAllByRole('button', { name: '복사' })[2])
    await waitFor(() =>
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith(ITEM_BASE.copy.tiktokCaption)
    )
  })

  it('renders on demand and saves the returned MP4', async () => {
    serve(KIT, () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'video/mp4' }),
      blob: async () => new Blob(['mp4']),
      json: async () => null,
    }))
    render(<ShortVideoKitPanel />)
    fireEvent.click(await screen.findByRole('button', { name: /영상 만들어서 받기/ }))
    await waitFor(() => expect(createObjectURL).toHaveBeenCalled())
    const call = mockFetch.mock.calls.find((c) => String(c[0]).includes('/render'))!
    expect(call[1]).toMatchObject({ method: 'POST' })
    expect(JSON.parse(String((call[1] as RequestInit).body))).toEqual({
      date: '2026-12-10',
      draftId: 'fresh-1',
    })
    expect(clickSpy).toHaveBeenCalled()
  })

  it('offers a TikTok/Shorts re-render for a stored IG reel (its last line may say "link in bio")', async () => {
    serve(KIT, () => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'video/mp4' }),
      blob: async () => new Blob(['mp4']),
      json: async () => null,
    }))
    render(<ShortVideoKitPanel />)
    const btn = await screen.findByRole('button', { name: /틱톡·쇼츠용으로 새로 만들기/ })
    // 저장 릴스 다운로드 링크는 그대로 있다.
    expect(screen.getByRole('link', { name: /영상 다운로드/ })).toBeInTheDocument()
    fireEvent.click(btn)
    await waitFor(() => expect(createObjectURL).toHaveBeenCalled())
    const call = mockFetch.mock.calls.find((c) => String(c[0]).includes('/render'))!
    expect(JSON.parse(String((call[1] as RequestInit).body))).toEqual({
      date: '2026-12-10',
      draftId: 'stored-1',
    })
  })

  it('shows a Korean message when another render is running', async () => {
    serve(KIT, () => ({
      ok: false,
      status: 503,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ success: false, error: { message: 'render_in_progress' } }),
    }))
    render(<ShortVideoKitPanel />)
    fireEvent.click(await screen.findByRole('button', { name: /영상 만들어서 받기/ }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('영상을 만들지 못했어요. 지금 다른 영상을 만드는 중이에요.')
    expect(alert).not.toHaveTextContent('render_in_progress')
  })

  it('does not crash on an unexpected response shape', async () => {
    serve({})
    render(<ShortVideoKitPanel />)
    expect(await screen.findByText('숏폼 키트를 불러오지 못했어요.')).toBeInTheDocument()
  })

  it('a day that cannot be loaded is not "nothing to make", keeps the day buttons and can be retried', async () => {
    serve(KIT)
    render(<ShortVideoKitPanel />)
    expect(await screen.findAllByTestId('short-video-kit-item')).toHaveLength(2)

    const fail = async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: { message: 'boom' } }),
    })
    mockFetch.mockImplementation(fail)
    const other = KIT.days.find((d) => d !== KIT.today) as string
    fireEvent.click(screen.getByRole('button', { name: other.slice(5) }))
    expect(await screen.findByText('숏폼 키트를 불러오지 못했어요.')).toBeInTheDocument()
    expect(screen.queryByText(/영상으로 만들 글이 없어요/)).toBeNull()
    expect(screen.queryAllByTestId('short-video-kit-item')).toHaveLength(0)
    expect(screen.getByRole('button', { name: '오늘 12-10' })).toBeInTheDocument()

    serve({ ...KIT, date: other, items: [] })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('이 날짜에는 영상으로 만들 글이 없어요.')).toBeInTheDocument()
  })
})
