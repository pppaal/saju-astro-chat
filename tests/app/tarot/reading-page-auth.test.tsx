import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import TarotReadingPageWrapper from '@/app/tarot/[categoryName]/[spreadId]/page'

const mockUseSession = vi.fn()

vi.mock('next/navigation', () => ({
  useParams: () => ({ categoryName: 'general-insight', spreadId: 'quick-reading' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('question=test-question'),
}))

const showLogin = vi.fn()
let gameOverrides: Record<string, unknown> = {}

vi.mock('next-auth/react', () => ({
  useSession: () => mockUseSession(),
}))

vi.mock('@/contexts/CreditModalContext', () => ({
  useCreditModal: () => ({
    showDepleted: vi.fn(),
    showLowCredits: vi.fn(),
    checkAndShowModal: vi.fn(() => false),
  }),
}))

// 페이지가 useRequireLogin(LoginModalContext) 을 쓰므로 모킹 — 안 하면
// "useLoginModal must be used within LoginModalProvider" 로 렌더가 throw.
vi.mock('@/contexts/LoginModalContext', () => ({
  useRequireLogin: () => vi.fn(),
  useLoginModal: () => ({ showLogin, hideLogin: vi.fn() }),
}))

vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (_key: string, fallback?: string) => fallback || '',
    translate: (_key: string, fallback: string) => fallback,
    language: 'en',
  }),
}))

vi.mock('@/app/tarot/[categoryName]/[spreadId]/hooks', () => ({
  useTarotGame: () => ({
    gameState: 'loading',
    spreadInfo: null,
    selectedDeckStyle: 'celestial',
    selectedColor: { id: 'celestial' },
    selectedIndices: [],
    selectionOrderMap: new Map(),
    readingResult: null,
    interpretation: null,
    drawError: null,
    revealedCards: [],
    isSpreading: false,
    userTopic: 'test-question',
    questionAnalysis: null,
    personalizationOptions: { includeSaju: true, includeAstrology: true },
    setGameState: vi.fn(),
    setInterpretation: vi.fn(),
    handlePersonalizationChange: vi.fn(),
    handleColorSelect: vi.fn(),
    handleStartReading: vi.fn(),
    handleCardClick: vi.fn(),
    handleCardReveal: vi.fn(),
    handleRedraw: vi.fn(),
    isCardRevealed: vi.fn().mockReturnValue(false),
    canRevealCard: vi.fn().mockReturnValue(false),
    ...gameOverrides,
  }),
  useTarotInterpretation: () => ({
    isSaved: false,
    saveMessage: '',
    fetchInterpretation: vi.fn(),
    handleSaveReading: vi.fn(),
  }),
}))

vi.mock('@/app/tarot/[categoryName]/[spreadId]/components/PageContent', () => ({
  PageContent: () => <div data-testid="tarot-page-content">Tarot Page Content</div>,
}))

vi.mock('@/app/tarot/[categoryName]/[spreadId]/utils', () => ({
  smoothScrollTo: vi.fn(),
}))

describe('tarot reading page access', () => {
  beforeEach(() => {
    mockUseSession.mockReset()
    showLogin.mockReset()
    gameOverrides = {}
  })

  it('renders the reading content for unauthenticated guest users', async () => {
    mockUseSession.mockReturnValue({ status: 'unauthenticated' })

    render(<TarotReadingPageWrapper />)

    expect(await screen.findByTestId('tarot-page-content')).toBeInTheDocument()
  })

  it('renders the reading content for authenticated users', async () => {
    mockUseSession.mockReturnValue({ status: 'authenticated' })

    render(<TarotReadingPageWrapper />)

    expect(await screen.findByTestId('tarot-page-content')).toBeInTheDocument()
  })

  // FX-01: 비로그인으로 카드를 다 고르면 '고른 카드는 저장해 뒀어요' 로그인 모달을 1회 자동으로
  // 띄우고, 복귀 주소엔 고른 자리·덱·질문이 실린다.
  it('opens the "cards saved" sign-in prompt once, with the picks in the return URL', async () => {
    mockUseSession.mockReturnValue({ status: 'unauthenticated' })
    gameOverrides = { gameState: 'signin-required', selectedIndices: [4, 17, 31] }

    const { rerender } = render(<TarotReadingPageWrapper />)
    await screen.findByTestId('tarot-page-content')

    expect(showLogin).toHaveBeenCalledTimes(1)
    const [returnUrl, context] = showLogin.mock.calls[0]
    expect(context).toBe('tarot_cards')
    const url = new URL(returnUrl, 'https://x.test')
    expect(url.pathname).toBe('/tarot/general-insight/quick-reading')
    expect(url.searchParams.get('picks')).toBe('4,17,31')
    expect(url.searchParams.get('deck')).toBe('celestial')
    expect(url.searchParams.get('question')).toBe('test-question')

    rerender(<TarotReadingPageWrapper />)
    expect(showLogin).toHaveBeenCalledTimes(1)
  })
})
