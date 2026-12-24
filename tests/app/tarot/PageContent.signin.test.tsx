/**
 * FX-01: 비로그인 방문자가 카드를 다 고른 뒤 화면 — 한국어 '인증이 필요합니다' 에러 대신
 * 고른 카드 그대로 + 영어 가입 안내. 사전(dict)이 아직 안 왔을 때 translate 가 돌려주는
 * 폴백 문구까지 영어여야 한다(예전 폴백이 한국어라 EN 화면에 그대로 샜다).
 */
import '@/components/site/NoticeScreen' // fetched on demand in the app
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import {
  PageContent,
  type PageContentProps,
} from '@/app/tarot/[categoryName]/[spreadId]/components/PageContent'
import { CARD_COLORS } from '@/app/tarot/[categoryName]/[spreadId]/constants'
import { classifyTarotDrawError } from '@/app/tarot/utils/errorHandling'
import { tarotThemes } from '@/lib/tarot/tarot-spreads-data'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/tarot/general-insight/past-present-future',
  useSearchParams: () => new URLSearchParams(),
}))

const HANGUL = /[\uac00-\ud7a3]/

const spread = tarotThemes.flatMap((t) => t.spreads).find((s) => s.id === 'past-present-future')!

function baseProps(over: Partial<PageContentProps> = {}): PageContentProps {
  return {
    gameState: 'picking',
    spreadInfo: spread,
    selectedColor: CARD_COLORS[0],
    selectedDeckStyle: CARD_COLORS[0].id,
    selectedIndices: [],
    selectionOrderMap: new Map(),
    revealedCards: [],
    isSpreading: false,
    userTopic: 'What should I focus on this month?',
    questionAnalysis: null,
    personalizationOptions: { includeSaju: false, includeAstrology: false },
    readingResult: null,
    interpretation: null,
    drawError: null,
    detailedSectionRef: { current: null },
    isSaving: false,
    isSaved: false,
    saveMessage: '',
    isGuestUser: true,
    signInUrl: '/auth/signin',
    handleColorSelect: vi.fn(),
    handleStartReading: vi.fn(),
    handleCardClick: vi.fn(),
    handleCardReveal: vi.fn(),
    handleRedraw: vi.fn(),
    handleRetryDraw: vi.fn(),
    isCardRevealed: () => false,
    canRevealCard: () => false,
    handleSaveReading: vi.fn(async () => {}),
    handleReset: vi.fn(),
    handlePersonalizationChange: vi.fn(),
    language: 'en',
    // 사전이 아직 안 온 순간 — 폴백 문구가 그대로 화면에 나간다.
    translate: (_key: string, fallback: string) => fallback,
    ...over,
  }
}

describe('PageContent — guest finished picking (FX-01)', () => {
  afterEach(cleanup)

  it('keeps the picked cards and shows an English "Your cards are saved" prompt', () => {
    const onSignIn = vi.fn()
    const onRedraw = vi.fn()
    const selectionOrderMap = new Map([
      [4, 1],
      [17, 2],
      [31, 3],
    ])
    render(
      <PageContent
        {...baseProps({
          gameState: 'signin-required',
          selectedIndices: [4, 17, 31],
          selectionOrderMap,
          handleSignInForCards: onSignIn,
          handleRedraw: onRedraw,
        })}
      />
    )
    const panel = screen.getByTestId('saved-cards-signin-panel')
    expect(panel.textContent).toContain('Your cards are saved')
    expect(panel.textContent).toContain('Sign up free to see your reading.')
    expect(document.body.textContent ?? '').not.toMatch(HANGUL)
    // 고른 카드 3장이 위 슬롯에 그대로 있다.
    expect(screen.getAllByAltText(/^Selected \d$/)).toHaveLength(3)
    expect(screen.queryByText(/sign in again/i)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Sign up free to see my reading' }))
    expect(onSignIn).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Pick different cards' }))
    expect(onRedraw).toHaveBeenCalledTimes(1)
  })

  it('no prompt while still picking', () => {
    render(<PageContent {...baseProps({ handleSignInForCards: vi.fn() })} />)
    expect(screen.queryByTestId('saved-cards-signin-panel')).toBeNull()
  })

  it.each([401, 402, 403, 500])(
    'draw error %i renders English copy even before the dictionary loads',
    (status) => {
      render(
        <PageContent
          {...baseProps({
            gameState: 'error',
            drawError: classifyTarotDrawError(status, { error: '인증이 필요합니다' }, false),
          })}
        />
      )
      const text = document.body.textContent ?? ''
      expect(text).not.toMatch(HANGUL)
      expect(text.length).toBeGreaterThan(20)
    }
  )

  it('the "revealing" loader falls back to English too', () => {
    render(<PageContent {...baseProps({ gameState: 'revealing' })} />)
    expect(document.body.textContent).toContain('Spreading the cards...')
    expect(document.body.textContent ?? '').not.toMatch(HANGUL)
  })
})

describe('PageContent — an address that names no spread', () => {
  afterEach(cleanup)

  it('says so in plain words and leads to all spreads', async () => {
    render(<PageContent {...baseProps({ gameState: 'error', spreadInfo: null })} />)
    const title = await screen.findByRole('heading', { level: 1 })
    expect(title.textContent).toBe('We can’t find that spread')
    expect(screen.getByRole('link', { name: 'See all spreads' })).toHaveAttribute('href', '/tarot')
    expect(document.body.textContent).toContain('Nothing was charged.')
    expect(document.body.textContent).not.toMatch(/invalid access|\p{Extended_Pictographic}/iu)
  })

  it('keeps the way to more credits when the draw failed for lack of them', () => {
    const drawError = classifyTarotDrawError(402, { error: 'x' }, false)
    render(<PageContent {...baseProps({ gameState: 'error', drawError })} />)
    expect(screen.getByRole('link', { name: 'Get credits' })).toHaveAttribute('href', '/pricing')
  })
})

describe('SavedCardsSignInPanel — KO stays available behind the switch', () => {
  afterEach(() => {
    cleanup()
    vi.doUnmock('@/i18n/localeSwitch')
    vi.resetModules()
  })

  it('EN-only: even language="ko" renders English', async () => {
    const { SavedCardsSignInPanel } =
      await import('@/app/tarot/[categoryName]/[spreadId]/components/SavedCardsSignInPanel')
    render(<SavedCardsSignInPanel language="ko" onSignIn={vi.fn()} onPickAgain={vi.fn()} />)
    expect(screen.getByText('Your cards are saved')).toBeInTheDocument()
    expect(document.body.textContent ?? '').not.toMatch(HANGUL)
  })

  it('KO re-enabled: Korean copy comes back', async () => {
    vi.resetModules()
    vi.doMock('@/i18n/localeSwitch', async (importOriginal) => {
      const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
      return { ...m, ...m.createLocalePolicy(true) }
    })
    const { SavedCardsSignInPanel } =
      await import('@/app/tarot/[categoryName]/[spreadId]/components/SavedCardsSignInPanel')
    render(<SavedCardsSignInPanel language="ko" onSignIn={vi.fn()} onPickAgain={vi.fn()} />)
    expect(screen.getByText('고른 카드는 저장해 뒀어요')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다른 카드 고르기' })).toBeInTheDocument()
  })
})
