import React from 'react'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'

// --- mocks ------------------------------------------------------------------

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, prefetch: vi.fn() }),
  usePathname: () => '/tarot',
}))

const i18nState = vi.hoisted(() => ({ locale: 'ko' as 'ko' | 'en' }))
vi.mock('@/i18n/I18nProvider', () => ({
  I18nProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useI18n: () => ({
    locale: i18nState.locale,
    setLocale: vi.fn(),
    t: (_k: string, f?: string) => f,
  }),
}))

const sessionState = vi.hoisted(() => ({ status: 'unauthenticated' as string }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: sessionState.status, data: null, update: vi.fn() }),
}))

const apiFetch = vi.fn()
vi.mock('@/lib/api', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}))

const savePendingChat = vi.fn()
const loadPendingChat = vi.fn()
const clearPendingChat = vi.fn()
vi.mock('@/lib/chat/pendingChat', () => ({
  savePendingChat: (...a: unknown[]) => savePendingChat(...a),
  loadPendingChat: (...a: unknown[]) => loadPendingChat(...a),
  clearPendingChat: (...a: unknown[]) => clearPendingChat(...a),
}))

// next/image → plain img.
vi.mock('next/image', () => ({
  default: (props: Record<string, unknown>) => {
    // eslint-disable-next-line jsx-a11y/alt-text
    return <img {...(props as React.ImgHTMLAttributes<HTMLImageElement>)} />
  },
}))

import TarotChatScreen from '@/components/tarot/TarotChatScreen'
import { DECK_STYLES, DECK_STYLE_INFO } from '@/lib/tarot/tarot.types'
import { tarotThemes } from '@/lib/tarot/tarot-spreads-data'

const box = () => screen.getByRole<HTMLTextAreaElement>('textbox')
const type = (text: string) => fireEvent.change(box(), { target: { value: text } })
const send = () => screen.getByRole('button', { name: /^(Start reading|리딩 시작)$/ })

describe('TarotChatScreen', () => {
  // Every question passes the help check, a download of its own in the browser: have it here first.
  beforeAll(async () => {
    await import('@/lib/safety/crisis')
  })
  beforeEach(() => {
    push.mockReset()
    apiFetch.mockReset()
    savePendingChat.mockReset()
    loadPendingChat.mockReset()
    clearPendingChat.mockReset()
    i18nState.locale = 'ko'
    sessionState.status = 'unauthenticated'
    loadPendingChat.mockReturnValue(null)
  })
  afterEach(() => cleanup())

  it('asks one thing, with eight questions to tap (ko)', () => {
    render(<TarotChatScreen />)
    expect(
      screen.getByRole('heading', { level: 1, name: '카드에 무엇을 물어볼까요?' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '헤어진 그 사람, 다시 연락 올까요?' })
    ).toBeInTheDocument()
    expect(box()).toBeInTheDocument()
  })

  it('stands on the page of the site: its header, menu and footer (en)', () => {
    i18nState.locale = 'en'
    const { container } = render(<TarotChatScreen />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'What do you want to ask the cards?' })
    ).toBeInTheDocument()
    expect(container.querySelectorAll('[data-paper]')).toHaveLength(1)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Will my ex reach out again?' })).toBeInTheDocument()
  })

  it('does not prefetch any card images on first view (FX-06: was 78 animated fronts, ~73MB)', async () => {
    vi.useFakeTimers()
    const requested: string[] = []
    const RealImage = window.Image
    class SpyImage {
      set src(v: string) {
        requested.push(v)
      }
    }
    // @ts-expect-error — test double for the browser Image constructor
    window.Image = SpyImage
    const ric = (window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback
    ;(
      window as unknown as { requestIdleCallback: (cb: () => void) => number }
    ).requestIdleCallback = (cb) => {
      cb()
      return 1
    }
    try {
      render(<TarotChatScreen />)
      await vi.advanceTimersByTimeAsync(5000)
      expect(requested.filter((src) => src.includes('/images/tarot/'))).toEqual([])
      // The backs come with the window they are chosen in.
      const imgs = Array.from(document.querySelectorAll('img')).map((i) => i.getAttribute('src'))
      expect(imgs.filter((src) => src?.includes('/images/tarot/'))).toEqual([])
    } finally {
      window.Image = RealImage
      ;(window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback = ric
      vi.useRealTimers()
    }
  })

  it('has a plain link to the free card of the day', () => {
    i18nState.locale = 'en'
    render(<TarotChatScreen />)
    expect(screen.getByRole('link', { name: 'See today’s card' })).toHaveAttribute(
      'href',
      '/tarot/daily'
    )
  })

  it('says what the reading costs before it is started', () => {
    i18nState.locale = 'en'
    render(<TarotChatScreen />)
    expect(screen.getByRole('button', { name: /^How many cards/ })).toHaveTextContent(
      '3-Card Reading, 1 credit'
    )
  })

  it('pushes to the reading route after a successful prefetch (typed question)', async () => {
    sessionState.status = 'authenticated'
    apiFetch.mockResolvedValue({ ok: true, status: 200 })
    render(<TarotChatScreen />)

    type('연애운 어때요?')
    fireEvent.click(send())

    await waitFor(() => expect(push).toHaveBeenCalled())
    const dest = push.mock.calls[0][0] as string
    expect(dest).toContain('/tarot/')
    expect(dest).toContain(`question=${encodeURIComponent('연애운 어때요?')}`)
    expect(dest).toContain('deck=')
    expect(apiFetch).toHaveBeenCalledWith(
      '/api/tarot/prefetch',
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('starts a reading directly from a seed-question chip', async () => {
    sessionState.status = 'authenticated'
    apiFetch.mockResolvedValue({ ok: true, status: 200 })
    render(<TarotChatScreen />)

    fireEvent.click(screen.getByRole('button', { name: '이번 달 금전운은 어떤가요?' }))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(push.mock.calls[0][0] as string).toContain(
      `question=${encodeURIComponent('이번 달 금전운은 어떤가요?')}`
    )
  })

  it('does not navigate when the question is blank', () => {
    render(<TarotChatScreen />)
    fireEvent.click(send()) // nothing written yet
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(apiFetch).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('saves a pending chat (no navigation) when prefetch returns 401 (session expired)', async () => {
    sessionState.status = 'authenticated'
    apiFetch.mockResolvedValue({ ok: false, status: 401 })
    render(<TarotChatScreen />)

    type('취업운 알려줘')
    fireEvent.click(send())

    await waitFor(() => expect(savePendingChat).toHaveBeenCalled())
    expect(savePendingChat).toHaveBeenCalledWith(
      'tarot',
      expect.objectContaining({ question: '취업운 알려줘' })
    )
    expect(push).not.toHaveBeenCalled()
  })

  it('still navigates when prefetch throws (network error is non-blocking)', async () => {
    sessionState.status = 'authenticated'
    apiFetch.mockRejectedValue(new Error('offline'))
    render(<TarotChatScreen />)

    type('건강운?')
    fireEvent.click(send())

    await waitFor(() => expect(push).toHaveBeenCalled())
  })

  it('submits on Enter (no shift) via keydown handler', async () => {
    sessionState.status = 'authenticated'
    apiFetch.mockResolvedValue({ ok: true, status: 200 })
    render(<TarotChatScreen />)
    type('결혼운?')
    fireEvent.keyDown(box(), { key: 'Enter', shiftKey: false })
    await waitFor(() => expect(push).toHaveBeenCalled())
  })

  // 손님은 카드부터 고른다 — prefetch(401 → 전역 로그인 모달)를 건너뛰고 질문 · 덱을 실어 리딩 화면으로.
  // 가입 안내는 카드를 다 고른 뒤 리딩 화면이 띄운다('Your cards are saved').
  describe('guest (unauthenticated) goes straight to card picking', () => {
    it('seed chip → reading page with question + deck, no prefetch, no login prompt draft', async () => {
      i18nState.locale = 'en'
      render(<TarotChatScreen />)

      fireEvent.click(screen.getByRole('button', { name: 'Will my ex reach out again?' }))

      await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
      const dest = push.mock.calls[0][0] as string
      expect(dest).toMatch(/^\/tarot\/[^/?]+\/past-present-future\?/)
      const qs = new URLSearchParams(dest.split('?')[1])
      expect(qs.get('question')).toBe('Will my ex reach out again?')
      expect(qs.get('deck')).toBeTruthy()
      // 자동 시작(크레딧 차감 경로)은 로그인 후 복귀에만 — 손님 이동엔 없다.
      expect(qs.get('autostart')).toBeNull()
      expect(apiFetch).not.toHaveBeenCalled()
      expect(savePendingChat).not.toHaveBeenCalled()
    })

    it('typed question → same direct route, encoded question kept', async () => {
      render(<TarotChatScreen />)
      type('  연애운 & 이직?  ')
      fireEvent.click(send())

      await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
      const dest = push.mock.calls[0][0] as string
      expect(dest).toContain(`question=${encodeURIComponent('연애운 & 이직?')}`)
      expect(apiFetch).not.toHaveBeenCalled()
    })

    it('keeps the chosen deck in the reading URL', async () => {
      i18nState.locale = 'en'
      render(<TarotChatScreen />)
      fireEvent.click(screen.getByRole('button', { name: /^Card backs/ }))
      const second = DECK_STYLE_INFO[DECK_STYLES[1]]
      const sheet = screen.getByRole('dialog', { name: 'Choose your card backs' })
      expect(within(sheet).getAllByRole('radio')).toHaveLength(DECK_STYLES.length)
      fireEvent.click(within(sheet).getByRole('radio', { name: new RegExp(`^${second.name}`) }))
      fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByRole('button', { name: /^Card backs/ })).toHaveTextContent(second.name)
      fireEvent.click(screen.getByRole('button', { name: 'Which way on this choice?' }))

      await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
      const qs = new URLSearchParams((push.mock.calls[0][0] as string).split('?')[1])
      expect(qs.get('deck')).toBe(second.id)
      expect(apiFetch).not.toHaveBeenCalled()
    })
  })

  it('while the session is still loading it takes the signed-in path (prefetch; 401 still saves the draft)', async () => {
    sessionState.status = 'loading'
    apiFetch.mockResolvedValue({ ok: false, status: 401 })
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: '이번 달 금전운은 어떤가요?' }))

    await waitFor(() => expect(savePendingChat).toHaveBeenCalled())
    expect(apiFetch).toHaveBeenCalledWith(
      '/api/tarot/prefetch',
      expect.objectContaining({ method: 'POST' })
    )
    expect(push).not.toHaveBeenCalled()
  })

  it('while loading, a successful prefetch still navigates (no early sign-in)', async () => {
    sessionState.status = 'loading'
    apiFetch.mockResolvedValue({ ok: true, status: 200 })
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: '이번 달 금전운은 어떤가요?' }))
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
    expect(savePendingChat).not.toHaveBeenCalled()
  })

  it('does NOT submit on Shift+Enter', () => {
    render(<TarotChatScreen />)
    type('결혼운?')
    fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true })
    expect(apiFetch).not.toHaveBeenCalled()
  })

  it('shows every spread name in full, with its cost under it', () => {
    i18nState.locale = 'en'
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: /^How many cards/ }))
    const sheet = screen.getByRole('dialog', { name: 'How many cards?' })
    for (const [title, cost] of [
      ['1-Card Reading', '1 credit.'],
      ['3-Card Reading', '1 credit.'],
      ['7-Card Reading', '2 credits.'],
    ]) {
      expect(
        within(sheet).getByRole('radio', { name: new RegExp(`^${title}`) })
      ).toHaveAccessibleName(expect.stringContaining(cost))
    }
  })

  it('reads with the number of cards that was chosen; Escape leaves the window', async () => {
    i18nState.locale = 'en'
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: /^How many cards/ }))
    fireEvent.click(screen.getByRole('radio', { name: /^7-Card Reading/ }))
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('button', { name: /^How many cards/ })).toHaveTextContent(
      '7-Card Reading, 2 credits'
    )

    type('Should I move?')
    fireEvent.click(send())
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
    const seven = tarotThemes.flatMap((theme) => theme.spreads).find((s) => s.cardCount === 7)!
    expect(push.mock.calls[0][0] as string).toContain(`/${seven.id}?`)
  })

  it('auto-resumes a pending reading once authenticated', async () => {
    sessionState.status = 'authenticated'
    loadPendingChat.mockReturnValue({
      question: '이어서 볼래요',
      deck: 'classic',
      categoryId: 'love',
      spreadId: 'past-present-future',
    })
    render(<TarotChatScreen />)
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(clearPendingChat).toHaveBeenCalledWith('tarot')
    expect(push.mock.calls[0][0] as string).toContain('autostart=1')
  })

  it('keeps words that were written before the page woke up', async () => {
    i18nState.locale = 'en'
    const place = document.body.appendChild(document.createElement('div'))
    place.innerHTML = renderToString(<TarotChatScreen />)
    place.querySelector('textarea')!.value = 'Will it work out?'
    const root = await act(async () => hydrateRoot(place, <TarotChatScreen />))
    expect(place.querySelector('textarea')!.value).toBe('Will it work out?')
    expect(send()).toBeEnabled()
    await act(async () => root.unmount())
    place.remove()
  })
})
