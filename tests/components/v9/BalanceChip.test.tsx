/**
 * BalanceChip — 잔액 칩(S1b, 시안 Counselor9): normal '12 CREDITS' · low(≤2) '2 LEFT' 먹 채움 ·
 * zero 'TOP UP' · guest '5 FREE · SIGN IN'. 이름은 '12 credits left. Top up' 꼴. 값만 받고 가져오지
 * 않는다 — 잔액을 모르면 그리지 않는다. 가입 보너스 수는 SIGNUP_BONUS. 빨강 없음.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { fireEvent, render, screen } from '@testing-library/react'
import BalanceChip, {
  LOW_BALANCE_MAX,
  balanceChipLabel,
  balanceChipState,
} from '@/components/v9/BalanceChip'
import { SIGNUP_BONUS } from '@/lib/credits/creditService'

const CSS = readFileSync(
  path.resolve(__dirname, '../../../src/components/v9/BalanceChip.module.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '')

describe('balanceChipState', () => {
  it.each([
    [12, false, 'normal'],
    [3, false, 'normal'],
    [2, false, 'low'],
    [1, false, 'low'],
    [0, false, 'zero'],
    [-1, false, 'zero'],
    [12, true, 'guest'],
    [null, true, 'guest'],
    [null, false, null],
    [undefined, false, null],
    [Number.NaN, false, null],
  ] as const)('balance=%s guest=%s → %s', (balance, guest, state) => {
    expect(balanceChipState(balance, guest)).toBe(state)
  })

  it('low 경계는 2(브리프 §3.2)', () => {
    expect(LOW_BALANCE_MAX).toBe(2)
  })
})

describe('balanceChipLabel', () => {
  it.each([
    ['normal', 12, 'en', '12 credits left. Top up'],
    ['low', 2, 'en', '2 credits left. Top up'],
    ['low', 1, 'en', '1 credit left. Top up'],
    ['zero', 0, 'en', 'No credits left. Top up'],
    ['normal', 12, 'ko', '크레딧 12개 남음. 충전하기'],
  ] as const)('%s %d %s → %s', (state, n, locale, label) => {
    expect(balanceChipLabel(state, n, locale)).toBe(label)
  })

  it('게스트 이름의 수는 SIGNUP_BONUS', () => {
    expect(balanceChipLabel('guest', null, 'en')).toBe(`Sign in for ${SIGNUP_BONUS} free credits`)
  })
})

describe('BalanceChip', () => {
  it('normal — "12 credits", 이름 "12 credits left. Top up", 누르면 onClick', () => {
    const onClick = vi.fn()
    render(<BalanceChip balance={12} locale="en" onClick={onClick} />)
    const chip = screen.getByRole('button', { name: '12 credits left. Top up' })
    expect(chip).toHaveTextContent('12credits')
    expect(chip).toHaveAttribute('data-v9-balance', 'normal')
    expect(chip).toHaveAttribute('data-testid', 'balance-chip')
    expect(chip.className).toContain('normal')
    fireEvent.click(chip)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('low — "2 left", 먹 채움 클래스', () => {
    render(<BalanceChip balance={2} locale="en" onClick={() => {}} />)
    const chip = screen.getByRole('button', { name: '2 credits left. Top up' })
    expect(chip).toHaveTextContent('2left')
    expect(chip.className).toContain('low')
  })

  it('zero — "Top up" + 장식 더하기 표시', () => {
    const { container } = render(<BalanceChip balance={0} locale="en" href="/pricing" />)
    const chip = screen.getByRole('link', { name: 'No credits left. Top up' })
    expect(chip).toHaveAttribute('href', '/pricing')
    expect(chip).toHaveTextContent('Top up')
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('guest — "{SIGNUP_BONUS} free · Sign in"', () => {
    render(<BalanceChip guest locale="en" onClick={() => {}} />)
    const chip = screen.getByRole('button', { name: `Sign in for ${SIGNUP_BONUS} free credits` })
    expect(chip).toHaveTextContent(`${SIGNUP_BONUS} free · Sign in`)
    expect(chip).toHaveAttribute('data-v9-balance', 'guest')
  })

  it('잔액을 모르면(로그인 · null) 그리지 않는다', () => {
    const { container } = render(<BalanceChip balance={null} locale="en" onClick={() => {}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('행동이 없으면 읽기 전용 — 숨은 글자로 이름을 준다', () => {
    render(<BalanceChip balance={5} locale="en" testId="chip" />)
    const chip = screen.getByTestId('chip')
    expect(chip.tagName).toBe('SPAN')
    expect(chip).toHaveTextContent('5 credits left. Top up')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('ko — 한국어 글자', () => {
    render(<BalanceChip balance={2} locale="ko" onClick={() => {}} />)
    expect(screen.getByRole('button', { name: '크레딧 2개 남음. 충전하기' })).toHaveTextContent(
      '2남음'
    )
  })

  it('CSS — low 는 먹 채움, 빨강(--seal) 없음, 토큰만', () => {
    expect(CSS).toMatch(/\.low,[^{]*\{[^}]*background:\s*var\(--ink\)/)
    expect(CSS).toMatch(/\.low,[^{]*\{[^}]*color:\s*var\(--on-dark\)/)
    expect(CSS).not.toMatch(/--seal|--fire/)
    expect(CSS).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })
})
