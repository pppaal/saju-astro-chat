/**
 * FX-01: 비로그인 방문자가 카드를 다 고른 뒤 화면 — 한국어 '인증이 필요합니다' 에러 대신
 * 고른 카드 그대로 + 영어 가입 안내.
 */
import '@/components/site/NoticeScreen' // fetched on demand in the app
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react'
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
    selectedIndices: [],
    selectionOrderMap: new Map(),
    revealedCards: [],
    isSpreading: false,
    userTopic: 'What should I focus on this month?',
    questionAnalysis: null,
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
    language: 'en',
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
    expect(screen.getAllByText(/^Card \d, picked$/)).toHaveLength(3)
    // 더 고를 것이 없으니 덱은 자리를 비켜 준다.
    expect(screen.queryByRole('group', { name: 'The deck, face down' })).toBeNull()
    expect(screen.queryByText(/sign in again/i)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Sign up free to see my reading' }))
    expect(onSignIn).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Pick different cards' }))
    expect(onRedraw).toHaveBeenCalledTimes(1)
  })

  it('the deck: a tap picks a card, a picked one and a full table take no more', () => {
    const handleCardClick = vi.fn()
    const { rerender } = render(<PageContent {...baseProps({ handleCardClick })} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Pick 3 cards')
    const shuffle = () => screen.getByRole('button', { name: 'Shuffle again' })
    expect(shuffle()).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Card 5' }))
    expect(handleCardClick).toHaveBeenCalledWith(4)

    const picked = (indices: number[]) => ({
      handleCardClick,
      selectedIndices: indices,
      selectionOrderMap: new Map(indices.map((index, i) => [index, i + 1])),
    })
    rerender(<PageContent {...baseProps(picked([4]))} />)
    expect(screen.getByRole('status')).toHaveTextContent('1 of 3 picked')
    expect(screen.getByRole('button', { name: 'Card 5' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Card 6' })).toBeEnabled()
    expect(shuffle()).toBeEnabled()

    rerender(<PageContent {...baseProps(picked([4, 9, 20]))} />)
    expect(screen.getByRole('button', { name: 'Card 6' })).toBeDisabled()
    expect(shuffle()).toBeDisabled()
  })

  it('every step starts at the top of the page', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const { rerender } = render(<PageContent {...baseProps({ gameState: 'loading' })} />)
    act(() => rerender(<PageContent {...baseProps({ gameState: 'color-select' })} />))
    expect(scrollTo).not.toHaveBeenCalled() // a reload keeps its place
    act(() => rerender(<PageContent {...baseProps({ gameState: 'picking' })} />))
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 })
    scrollTo.mockRestore()
  })

  it('no prompt while still picking', () => {
    render(<PageContent {...baseProps({ handleSignInForCards: vi.fn() })} />)
    expect(screen.queryByTestId('saved-cards-signin-panel')).toBeNull()
  })

  it.each([401, 402, 403, 500])('draw error %i renders English copy', async (status) => {
    render(
      <PageContent
        {...baseProps({
          gameState: 'error',
          drawError: classifyTarotDrawError(status, { error: '인증이 필요합니다' }, false),
        })}
      />
    )
    await screen.findByRole('heading', { level: 1 })
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(HANGUL)
    expect(text.length).toBeGreaterThan(20)
  })

  it('while the cards are laid out it says so, in English', () => {
    render(<PageContent {...baseProps({ gameState: 'revealing' })} />)
    expect(document.body.textContent).toContain('Laying out your cards')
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

  it('keeps the way to more credits when the draw failed for lack of them', async () => {
    const drawError = classifyTarotDrawError(402, { error: 'x' }, false)
    render(<PageContent {...baseProps({ gameState: 'error', drawError })} />)
    expect(await screen.findByRole('link', { name: 'Get credits' })).toHaveAttribute(
      'href',
      '/pricing'
    )
    // Trying again would fail again.
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('asks for a new sign-in when the old one ran out', async () => {
    const drawError = classifyTarotDrawError(401, { error: 'x' }, false)
    render(<PageContent {...baseProps({ gameState: 'error', drawError })} />)
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/auth/signin'
    )
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('offers to try again when the draw failed for a moment', async () => {
    const handleRetryDraw = vi.fn()
    const drawError = classifyTarotDrawError(500, { error: 'x' }, false)
    render(<PageContent {...baseProps({ gameState: 'error', drawError, handleRetryDraw })} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(handleRetryDraw).toHaveBeenCalledTimes(1)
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
