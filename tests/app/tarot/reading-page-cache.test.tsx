/**
 * 같은 탭에서 새로 물었는데 같은 카드가 나온 경우 — 옛 질문의 리딩을 보여 주거나 저장하면 안 된다.
 * 같은 질문의 새로고침은 예전처럼 캐시로 이어진다(재호출 · 재과금 없음).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import TarotReadingPageWrapper from '@/app/tarot/[categoryName]/[spreadId]/page'

const drawn = {
  spread: { id: 'quick-reading', positions: [{ title: 'Answer' }] },
  drawnCards: [{ card: { id: 17, name: 'The Star' }, isReversed: true }],
}
const setInterpretation = vi.fn()
const fetchInterpretation = vi.fn()
let userTopic = ''
let page: { handleRetryInterpretation?: () => void; interpretationFailed?: boolean } = {}

vi.mock('next/navigation', () => ({
  useParams: () => ({ categoryName: 'general-insight', spreadId: 'quick-reading' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }))
// The same function on every render, as in the real app: a new one would start the effect by itself.
vi.mock('@/contexts/CreditModalContext', () => {
  const modal = { showDepleted: () => {} }
  return { useCreditModal: () => modal }
})
vi.mock('@/contexts/LoginModalContext', () => ({
  useRequireLogin: () => vi.fn(),
  useLoginModal: () => ({ showLogin: vi.fn(), hideLogin: vi.fn() }),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ translate: (_k: string, f: string) => f, language: 'en' }),
}))
vi.mock('@/app/tarot/[categoryName]/[spreadId]/hooks', () => ({
  useTarotGame: () => ({
    gameState: 'results',
    spreadInfo: drawn.spread,
    selectedDeckStyle: 'celestial',
    selectedIndices: [],
    readingResult: drawn,
    interpretation: { overall_message: '', card_insights: [], fallback: true },
    userTopic,
    questionAnalysis: null,
    personalizationOptions: {},
    setInterpretation,
    handleStartReading: vi.fn(),
  }),
  useTarotInterpretation: () => ({
    isSaved: true,
    fetchInterpretation,
    recoverLastInterpretation: vi.fn(async () => null),
    handleSaveReading: vi.fn(),
  }),
}))
vi.mock('@/app/tarot/[categoryName]/[spreadId]/components/PageContent', () => ({
  PageContent: (props: typeof page) => {
    page = props
    return null
  },
}))
vi.mock('@/app/tarot/[categoryName]/[spreadId]/utils', () => ({ smoothScrollTo: vi.fn() }))

const reading = (text: string) => ({ overall_message: text, card_insights: [], fallback: false })

/** 한 번 열고, 그 질문의 리딩이 화면에 놓일 때까지 기다린다. */
async function open(question: string) {
  userTopic = question
  setInterpretation.mockClear()
  fetchInterpretation.mockClear()
  render(<TarotReadingPageWrapper />)
  await waitFor(() => expect(setInterpretation).toHaveBeenCalled())
  const shown = setInterpretation.mock.calls.at(-1)?.[0].overall_message
  const key = fetchInterpretation.mock.calls[0]?.[1].idempotencyKey as string | undefined
  cleanup()
  return { shown, asked: fetchInterpretation.mock.calls.length, key }
}

beforeEach(() => {
  window.sessionStorage.clear()
  fetchInterpretation.mockImplementation(async () =>
    reading(`A long enough reading that answers: ${userTopic}`)
  )
})

describe('해석 캐시 — 질문까지 같아야 같은 리딩', () => {
  it('같은 카드라도 질문이 다르면 새로 읽는다', async () => {
    const first = await open('Will he reach out before the new year?')
    const second = await open('Should I take the new job?')

    expect(first.shown).toContain('Will he reach out')
    expect(second.asked).toBe(1)
    expect(second.shown).toContain('Should I take the new job?')
  })

  it('같은 질문 · 같은 카드를 다시 열면 캐시로 — 다시 부르지 않는다', async () => {
    const first = await open('Should I take the new job?')
    const again = await open('Should I take the new job?')

    expect(again.asked).toBe(0)
    expect(again.shown).toBe(first.shown)
  })

  it('요청 헤더로 나가는 키는 한글 질문에서도 ASCII', async () => {
    const thisMonth = await open('이번 달에 이직해도 될까?')
    const nextMonth = await open('다음 달에 이직해도 될까?')
    expect(thisMonth.key).toMatch(/^[\x20-\x7e]+$/)
    expect(nextMonth.key).toMatch(/^[\x20-\x7e]+$/)
    expect(nextMonth.key).not.toBe(thisMonth.key)
  })
})

describe('다시 시도', () => {
  it('실패한 뒤 누르면 정말 다시 묻는다', async () => {
    userTopic = 'Should I take the new job?'
    setInterpretation.mockClear()
    fetchInterpretation.mockReset()
    fetchInterpretation.mockResolvedValueOnce({ ...reading(''), fallback: true })
    fetchInterpretation.mockResolvedValue(
      reading('A long enough reading for the second try, at last.')
    )
    render(<TarotReadingPageWrapper />)
    await waitFor(() => expect(page.interpretationFailed).toBe(true))
    expect(fetchInterpretation).toHaveBeenCalledTimes(1)

    act(() => page.handleRetryInterpretation?.())
    await waitFor(() => expect(fetchInterpretation).toHaveBeenCalledTimes(2))
    await waitFor(() =>
      expect(setInterpretation.mock.calls.at(-1)?.[0].overall_message).toContain('second try')
    )
    expect(page.interpretationFailed).toBe(false)
    cleanup()
  })
})
