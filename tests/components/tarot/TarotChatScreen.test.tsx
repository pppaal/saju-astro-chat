import React from 'react'
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

// --- mocks ------------------------------------------------------------------

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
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

// AppShell — render children plainly; keep the props so layout wiring can be checked.
const appShellProps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))
vi.mock('@/components/ui/AppShell', () => ({
  AppShell: (props: { children: React.ReactNode } & Record<string, unknown>) => {
    appShellProps.current = props
    return <div data-testid="app-shell">{props.children}</div>
  },
}))

// next/image → plain img.
vi.mock('next/image', () => ({
  default: (props: Record<string, unknown>) => {
    // eslint-disable-next-line jsx-a11y/alt-text
    return <img {...(props as React.ImgHTMLAttributes<HTMLImageElement>)} />
  },
}))

// framer-motion → passthrough divs, keep AnimatePresence rendering children.
vi.mock('framer-motion', () => ({
  motion: new Proxy(
    {},
    {
      get: () => (props: Record<string, unknown>) => {
        const { children, ...rest } = props as { children?: React.ReactNode }
        return <div {...(rest as React.HTMLAttributes<HTMLDivElement>)}>{children}</div>
      },
    }
  ),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

// Capture the props ChatInputArea receives so we can drive send/keydown.
const chatInputProps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))
vi.mock('@/components/destiny-map/chat-panels', () => ({
  ChatInputArea: (props: Record<string, unknown>) => {
    chatInputProps.current = props
    const labels = props.labels as { placeholder?: string; send?: string }
    return (
      <div data-testid="chat-input-area">
        {props.topSlot as React.ReactNode}
        <textarea
          data-testid="chat-textarea"
          value={props.input as string}
          placeholder={labels?.placeholder}
          onChange={(e) => (props.onInputChange as (v: string) => void)(e.target.value)}
          onKeyDown={props.onKeyDown as React.KeyboardEventHandler}
        />
        <button data-testid="chat-send" onClick={props.onSend as () => void}>
          {labels?.send}
        </button>
      </div>
    )
  },
}))

import TarotChatScreen from '@/components/tarot/TarotChatScreen'
import { DECK_STYLES, DECK_STYLE_INFO } from '@/lib/tarot/tarot.types'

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
    chatInputProps.current = null
    i18nState.locale = 'ko'
    sessionState.status = 'unauthenticated'
    loadPendingChat.mockReturnValue(null)
  })
  afterEach(() => cleanup())

  it('renders the hero heading and seed-question chips (ko)', () => {
    render(<TarotChatScreen />)
    expect(
      screen.getByRole('heading', { name: '타로 마스터가 기다리고 있습니다' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '헤어진 그 사람, 다시 연락 올까요?' })
    ).toBeInTheDocument()
    expect(screen.getByTestId('chat-input-area')).toBeInTheDocument()
  })

  it('renders English copy when locale=en', () => {
    i18nState.locale = 'en'
    render(<TarotChatScreen />)
    expect(screen.getByRole('heading', { name: 'The Tarot Master Awaits' })).toBeInTheDocument()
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
      // The only card art on screen is the selected deck's back (rendered by <Image>).
      const imgs = Array.from(document.querySelectorAll('img')).map((i) => i.getAttribute('src'))
      expect(imgs.every((src) => !src || src.includes('/images/tarot/backs/'))).toBe(true)
    } finally {
      window.Image = RealImage
      ;(window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback = ric
      vi.useRealTimers()
    }
  })

  // 짧은 데스크톱(1366×657 · 배너)에서 덱 그림이 칩 줄을 덮었다 — 히어로는 남는 높이에 맞춰 접히는
  // 칸(TarotChatScreen.module.css)이고, 칩 줄 · 입력창은 그 칸 밖(뒤)에 있어 덮일 수 없다.
  it('keeps the question chips and composer outside the folding hero', () => {
    i18nState.locale = 'en'
    render(<TarotChatScreen />)
    const hero = document.querySelector('[data-tarot-hero]')
    const chips = document.querySelector('[data-tarot-chips]')
    const deck = document.querySelector('[data-tarot-deck]')
    const composer = screen.getByTestId('chat-input-area')
    expect(hero).not.toBeNull()
    expect(chips).not.toBeNull()
    expect(deck).not.toBeNull()
    expect(hero!.contains(screen.getByRole('heading', { level: 1 }))).toBe(true)
    expect(hero!.contains(deck)).toBe(true)
    expect(hero!.contains(chips)).toBe(false)
    expect(hero!.contains(composer)).toBe(false)
    // 위에서 아래로: 히어로 → 칩 줄 → 입력창.
    expect(hero!.compareDocumentPosition(chips!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(chips!.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(chips!.querySelectorAll('button')).toHaveLength(8)
    // 덱 그림은 장식 — 접혀 숨어도 읽기 도구에서 잃는 게 없다.
    expect(deck!.getAttribute('aria-hidden')).toBe('true')
    // 본문 위 여백은 히어로 안으로 옮겨(먼저 줄어들도록) 본문 자체는 pt-0.
    expect(String(appShellProps.current?.bodyClassName)).toMatch(/(^|\s)pt-0(\s|$)/)
  })

  // 가로로 눕힌 폰(Pixel 7 가로 863×360 · 배너): 입력창(sticky bottom:0)이 화면 바닥에 붙으려 헤더
  // 바로 밑까지 올라서 제목 · 오늘의 타로를 덮었다. 칩 줄과 입력창을 한 묶음(.dock)에 넣어 입력창이
  // 그 묶음 위끝(칩 줄 위)보다 위로 못 가게 한다 — 히어로는 묶음 밖, 묶음보다 앞. 높이와 상관없이 그대로다
  // (묶음을 푸는 규칙이 없는지는 tarotHeroFit).
  it('docks the chips and the composer together, after (never over) the hero', () => {
    i18nState.locale = 'en'
    render(<TarotChatScreen />)
    const hero = document.querySelector('[data-tarot-hero]')
    const dock = document.querySelector('[data-tarot-dock]')
    const chips = document.querySelector('[data-tarot-chips]')
    const composer = screen.getByTestId('chat-input-area')
    expect(dock).not.toBeNull()
    expect(dock!.contains(chips)).toBe(true)
    expect(dock!.contains(composer)).toBe(true)
    expect(dock!.contains(hero)).toBe(false)
    expect(hero!.contains(dock)).toBe(false)
    expect(hero!.compareDocumentPosition(dock!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // 묶음은 본문 안 히어로의 형제 — 같은 세로 줄(flex column)에서 히어로 바로 다음.
    expect(dock!.parentElement).toBe(hero!.parentElement)
  })

  it('opens the Deck & Spread menu with the short-screen placement class', async () => {
    i18nState.locale = 'en'
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: /Deck & Spread/ }))
    const menu = await screen.findByRole('menu')
    // 위로 여는 기본 배치(Tailwind) + 아주 낮은 화면에서 옆으로 여는 모듈 클래스.
    expect(menu.className).toMatch(/(^|\s)bottom-full(\s|$)/)
    expect(menu.className).toMatch(/optionsMenu/)
  })

  // 가로로 눕힌 폰(높이 440px 이하)에서 덱 · 스프레드 버튼을 보내기 줄로(345px 이하면 질문 칸과 한 줄로)
  // 내리는 고리 — 공용 입력창 클래스는 그대로 두고 네 칸에만 타로 클래스를 덧붙인다.
  it('hands the shared composer its own classes plus the tarot short-screen hooks', async () => {
    const shared = (await import('@/components/destiny-map/chat-panels/ChatInputArea.module.css'))
      .default as Record<string, string>
    render(<TarotChatScreen />)
    const passed = chatInputProps.current?.styles as Record<string, string> | undefined
    expect(passed).toBeDefined()
    const hooked: Record<string, RegExp> = {
      inputBox: /composerBox/,
      inputBoxTop: /composerTop/,
      textarea: /composerText/,
      inputBoxActions: /composerActions/,
    }
    for (const [key, cls] of Object.entries(shared)) {
      const tokens = passed![key]?.split(/\s+/) ?? []
      expect(tokens[0], key).toBe(cls)
      if (hooked[key]) {
        expect(tokens, key).toHaveLength(2)
        expect(tokens[1], key).toMatch(hooked[key])
      } else {
        expect(tokens, key).toHaveLength(1)
      }
    }
    for (const key of Object.keys(hooked)) expect(shared[key], key).toBeTruthy()
  })

  it('navigates to /tarot/daily when the daily-tarot chip is clicked', () => {
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: /오늘의 타로/ }))
    expect(push).toHaveBeenCalledWith('/tarot/daily')
  })

  it('pushes to the reading route after a successful prefetch (typed question)', async () => {
    sessionState.status = 'authenticated'
    apiFetch.mockResolvedValue({ ok: true, status: 200 })
    render(<TarotChatScreen />)

    fireEvent.change(screen.getByTestId('chat-textarea'), { target: { value: '연애운 어때요?' } })
    fireEvent.click(screen.getByTestId('chat-send'))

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
    fireEvent.click(screen.getByTestId('chat-send')) // input is empty
    expect(apiFetch).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('saves a pending chat (no navigation) when prefetch returns 401 (session expired)', async () => {
    sessionState.status = 'authenticated'
    apiFetch.mockResolvedValue({ ok: false, status: 401 })
    render(<TarotChatScreen />)

    fireEvent.change(screen.getByTestId('chat-textarea'), { target: { value: '취업운 알려줘' } })
    fireEvent.click(screen.getByTestId('chat-send'))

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

    fireEvent.change(screen.getByTestId('chat-textarea'), { target: { value: '건강운?' } })
    fireEvent.click(screen.getByTestId('chat-send'))

    await waitFor(() => expect(push).toHaveBeenCalled())
  })

  it('submits on Enter (no shift) via keydown handler', async () => {
    sessionState.status = 'authenticated'
    apiFetch.mockResolvedValue({ ok: true, status: 200 })
    render(<TarotChatScreen />)
    const ta = screen.getByTestId('chat-textarea')
    fireEvent.change(ta, { target: { value: '결혼운?' } })
    fireEvent.keyDown(ta, { key: 'Enter', shiftKey: false })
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
      fireEvent.change(screen.getByTestId('chat-textarea'), {
        target: { value: '  연애운 & 이직?  ' },
      })
      fireEvent.click(screen.getByTestId('chat-send'))

      await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
      const dest = push.mock.calls[0][0] as string
      expect(dest).toContain(`question=${encodeURIComponent('연애운 & 이직?')}`)
      expect(apiFetch).not.toHaveBeenCalled()
    })

    it('keeps the chosen deck in the reading URL', async () => {
      i18nState.locale = 'en'
      render(<TarotChatScreen />)
      fireEvent.click(screen.getByRole('button', { name: /Deck & Spread/ }))
      fireEvent.click(await screen.findByRole('menuitem', { name: /Deck/ }))
      const second = DECK_STYLE_INFO[DECK_STYLES[1]]
      fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${second.name}`) }))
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
    const ta = screen.getByTestId('chat-textarea')
    fireEvent.change(ta, { target: { value: '결혼운?' } })
    fireEvent.keyDown(ta, { key: 'Enter', shiftKey: true })
    expect(apiFetch).not.toHaveBeenCalled()
  })

  it('opens the deck modal from the options popover', async () => {
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: /덱·스프레드 선택/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: /덱 선택/ }))
    expect(await screen.findByRole('heading', { name: '타로 덱 선택' })).toBeInTheDocument()
  })

  it('opens the spread modal and selects a spread', async () => {
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: /덱·스프레드 선택/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: /스프레드 선택/ }))
    expect(await screen.findByRole('heading', { name: '카드 매수 선택' })).toBeInTheDocument()
  })

  it('shows every spread name in full — the cost sits under it, not beside it', async () => {
    i18nState.locale = 'en'
    render(<TarotChatScreen />)
    fireEvent.click(screen.getByRole('button', { name: /Deck & Spread/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: /Spread/ }))
    for (const [title, cost] of [
      ['1-Card Reading', '1 credit'],
      ['3-Card Reading', '1 credit'],
      ['7-Card Reading', '2 credits'],
    ]) {
      const name = await screen.findByText(title)
      expect(name).not.toHaveClass('truncate')
      expect(name).toHaveClass('block')
      expect(name.nextElementSibling).toHaveTextContent(cost)
    }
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
})
