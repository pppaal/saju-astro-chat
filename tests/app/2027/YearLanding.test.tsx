/**
 * /2027 첫 화면 — 생년 모달만 띄우던 게이트 대신 무엇을 받는지 · 무료 미리보기 · 가격을 먼저 보여 주고,
 * 버튼으로 폼을 연다. 닫으면 이 화면에 남는다(홈으로 튕기지 않음). 계산 실패 화면엔 다시 시도 ·
 * 생년 정보 고치기(FX-07). 가격은 넘겨받은 값 그대로 표시만 한다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

const h = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  stored: null as null | Record<string, unknown>,
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, refresh: h.refresh, replace: vi.fn() }),
}))
vi.mock('@/app/(main)/birthInfoStorage', () => ({
  getStoredBirthInfo: () => h.stored,
  buildReportBirthQuery: (info: { birthDate: string }, lang: string) =>
    `lang=${lang}&date=${info.birthDate}`,
}))
vi.mock('@/app/(main)/components/BirthInfoModal', () => ({
  default: ({
    open,
    onClose,
    onSaved,
    title,
  }: {
    open: boolean
    onClose: () => void
    onSaved: (i: Record<string, unknown>) => void
    title?: string
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" onClick={() => onSaved({ birthDate: '1990-05-15' })}>
          save
        </button>
      </div>
    ) : null,
}))

import YearLanding from '@/app/2027/YearLanding'
import { packCoverLine } from '@/app/2027/packCover'

beforeEach(() => {
  h.push.mockReset()
  h.refresh.mockReset()
  h.stored = null
})

describe('/2027 landing', () => {
  it('shows the year, the free preview and the price before any form', () => {
    render(<YearLanding lang="en" year={2027} price={25} signedIn={false} />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Your 2027, on one calendar' })
    ).toBeVisible()
    expect(screen.getByText('Free preview')).toBeInTheDocument()
    expect(
      screen.getByText('Your first stretch in full, with the reasons from both sides')
    ).toBeInTheDocument()
    expect(screen.getByText('25 credits, one time')).toBeInTheDocument()
    // 크레딧이 실제로 얼마인지 — pricing.ts 의 그리드 팩 값(표시만).
    expect(screen.getByTestId('year-price-cover')).toHaveTextContent(packCoverLine('en', 25)!)
    expect(screen.getByTestId('year-price-cover').textContent).toMatch(/^Covered by the \$/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('the CTA opens the form; Cancel closes it and stays on the page', () => {
    render(<YearLanding lang="en" year={2027} price={25} signedIn={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'See my free preview' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(h.push).not.toHaveBeenCalled()
    expect(screen.getByTestId('year-landing')).toBeInTheDocument()
  })

  // 실사이트 점검 Y1: 창이 화면 스타일(.root) 안에 있으면 .root 의 버튼 초기화가 창의 버튼과 도시 목록을
  // 23px 맨 글씨로 만들었다. 창은 화면 스타일 바깥에 그린다.
  it('renders the birth form outside the page style scope', () => {
    render(<YearLanding lang="en" year={2027} price={25} signedIn={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'See my free preview' }))
    const page = screen.getByTestId('year-landing')
    expect(page.contains(screen.getByRole('dialog'))).toBe(false)
  })

  it('saving the form opens the preview for that birth info', () => {
    render(<YearLanding lang="en" year={2027} price={25} signedIn={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'See my free preview' }))
    fireEvent.click(screen.getByRole('button', { name: 'save' }))
    expect(h.push).toHaveBeenCalledWith('/2027?lang=en&date=1990-05-15')
  })

  it('a returning visitor gets a one-tap button (no automatic redirect) and can use other info', () => {
    h.stored = { name: 'Alex', birthDate: '1990-05-15' }
    render(<YearLanding lang="en" year={2027} price={25} signedIn={false} />)
    expect(h.push).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Continue as Alex' }))
    expect(h.push).toHaveBeenCalledWith('/2027?lang=en&date=1990-05-15')
    fireEvent.click(screen.getByRole('button', { name: 'Use different birth info' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('/2027 calculation failure', () => {
  it('offers Try again (server recompute) and Edit birth info (form)', () => {
    render(<YearLanding lang="en" year={2027} price={25} mode="error" />)
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t compute your 2027 preview')
    expect(screen.getByText(/No credits were used/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(h.refresh).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Edit birth info' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'save' }))
    expect(h.push).toHaveBeenCalledWith('/2027?lang=en&date=1990-05-15')
  })
})
