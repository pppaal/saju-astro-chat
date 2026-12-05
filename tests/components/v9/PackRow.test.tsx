/**
 * PackRow — 팩 한 줄(S1b, 브리프 §3.5, 시안 Pricing9 · TopUp9). 숫자는 packDisplay(pricing.ts ·
 * creditCosts.ts) 결과만 받는다. 장부 줄: h3 크레딧 수, 'Buy 70 credits for $19.99', buy-pack-{id},
 * Recommended = Plus(글자 표지), starter 엔 buy-pack 표지 없음. 고르는 줄: 네이티브 라디오.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { fireEvent, render, screen, within } from '@testing-library/react'
import PackRow, { PackList } from '@/components/v9/PackRow'
import { packDisplay } from '@/lib/payments/packMath'
import { CREDIT_PACKS, getAllCreditPackIds } from '@/lib/config/pricing'

const CSS = readFileSync(
  path.resolve(__dirname, '../../../src/components/v9/PackRow.module.css'),
  'utf8'
).replace(/\/\*[\s\S]*?\*\//g, '')

const GRID = getAllCreditPackIds().filter((id) => !CREDIT_PACKS[id].firstPurchaseOnly)

describe('PackRow — 장부 줄(buy)', () => {
  it.each(GRID)('%s — 크레딧 h3 · 가격 · 질문당 · 결과 줄 · Buy 이름 · testid', (id) => {
    const pack = packDisplay(id, 'USD', 'en')
    const onBuy = vi.fn()
    render(
      <PackList>
        <PackRow pack={pack} locale="en" onBuy={onBuy} />
      </PackList>
    )
    const item = screen.getByRole('listitem')
    const article = within(item).getByRole('article')
    expect(within(article).getByRole('heading', { level: 3 })).toHaveTextContent(
      `${pack.credits}Credits`
    )
    expect(article).toHaveTextContent(pack.price)
    expect(article).toHaveTextContent(`≈ ${pack.perQuestionPrice} / question`)
    expect(article).toHaveTextContent(
      `≈ ${pack.questions} questions · or ${pack.largeSpreads} five-card spreads`
    )
    const buy = within(article).getByRole('button', {
      name: `Buy ${pack.credits} credits for ${pack.price}`,
    })
    expect(buy).toHaveAttribute('data-testid', `buy-pack-${id}`)
    expect(buy).toHaveTextContent('Buy')
    fireEvent.click(buy)
    expect(onBuy).toHaveBeenCalledWith(id)
  })

  it('Plus 만 Recommended — 글자 표지 + 먹 채운 알약, Best value 아님', () => {
    render(
      <PackList>
        {GRID.map((id) => (
          <PackRow key={id} pack={packDisplay(id, 'USD', 'en')} locale="en" onBuy={() => {}} />
        ))}
      </PackList>
    )
    const badges = screen.getAllByText('Recommended')
    expect(badges).toHaveLength(1)
    expect(badges[0].closest('li')).toHaveAttribute('data-pack', 'plus')
    expect(screen.getByTestId('buy-pack-plus').className).toContain('buyRec')
    expect(screen.getByTestId('buy-pack-mini').className).not.toContain('buyRec')
    expect(screen.queryByText(/best value/i)).toBeNull()
    expect(screen.queryByText(/bonus/i)).toBeNull()
  })

  it('첫 구매 한정(starter)은 buy-pack-starter 표지를 달지 않는다(그리드 밖 · e2e 09)', () => {
    render(
      <PackList>
        <PackRow pack={packDisplay('starter', 'USD', 'en')} locale="en" onBuy={() => {}} />
      </PackList>
    )
    expect(screen.queryByTestId('buy-pack-starter')).toBeNull()
    expect(screen.getByRole('listitem')).toHaveTextContent('First purchase · once')
  })

  it('buyHref 면 링크(게스트 → 로그인)', () => {
    render(
      <PackList>
        <PackRow pack={packDisplay('mini', 'USD', 'en')} locale="en" buyHref="/auth/signin" />
      </PackList>
    )
    const link = screen.getByRole('link', { name: /^Buy 12 credits for \$4\.99$/ })
    expect(link).toHaveAttribute('href', '/auth/signin')
    expect(link).toHaveAttribute('data-testid', 'buy-pack-mini')
  })

  it('막힘 — aria-disabled + 이유 줄 id, 눌러도 onBuy 없음(조용히 막힌 버튼 금지)', () => {
    const onBuy = vi.fn()
    render(
      <>
        <p id="why">Checking your session…</p>
        <PackList>
          <PackRow
            pack={packDisplay('plus', 'USD', 'en')}
            locale="en"
            onBuy={onBuy}
            disabled
            disabledReasonId="why"
          />
        </PackList>
      </>
    )
    const buy = screen.getByTestId('buy-pack-plus')
    expect(buy).toHaveAttribute('aria-disabled', 'true')
    expect(buy).toHaveAccessibleDescription('Checking your session…')
    expect(buy).not.toBeDisabled()
    fireEvent.click(buy)
    expect(onBuy).not.toHaveBeenCalled()
  })

  it('세금 별도면 가격 옆에 "+ tax where applicable"', () => {
    render(
      <PackList>
        <PackRow pack={packDisplay('mega', 'USD', 'en')} locale="en" taxExclusive />
      </PackList>
    )
    expect(screen.getByText('+ tax where applicable')).toBeInTheDocument()
  })

  it('ko — 질문당 · 결과 줄 · 구매 이름', () => {
    const pack = packDisplay('plus', 'KRW', 'ko')
    render(
      <PackList>
        <PackRow pack={pack} locale="ko" onBuy={() => {}} />
      </PackList>
    )
    expect(screen.getByText('질문당 약 ₩356')).toBeInTheDocument()
    expect(screen.getByText('질문 약 70번 · 또는 5장 스프레드 35번')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '70크레딧 ₩24,900에 구매' })).toBeInTheDocument()
    expect(screen.getByText('추천')).toBeInTheDocument()
  })
})

describe('PackRow — 고르는 줄(select)', () => {
  it('starter — 라디오 이름 "first purchase only", 결과 줄이 설명으로 붙는다', () => {
    const pack = packDisplay('starter', 'USD', 'en')
    const onSelect = vi.fn()
    render(
      <fieldset>
        <legend>Choose a pack</legend>
        <PackRow mode="select" name="pack" pack={pack} locale="en" checked onSelect={onSelect} />
      </fieldset>
    )
    const radio = screen.getByRole('radio', {
      name: `${pack.credits} credits for ${pack.price}, first purchase only`,
    })
    expect(radio).toBeChecked()
    expect(radio).toHaveAccessibleDescription(
      `${pack.questions} questions — or ${pack.largeSpreads} five-card spreads`
    )
    expect(radio.closest('label')!.className).toContain('checked')
    expect(radio.closest('label')).toHaveTextContent('First purchase · once')
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('일반 팩 — 고르면 onSelect(id), Recommended 는 이름에도 들어간다', () => {
    const onSelect = vi.fn()
    render(
      <>
        {(['standard', 'plus', 'mega'] as const).map((id) => (
          <PackRow
            key={id}
            mode="select"
            name="pack"
            pack={packDisplay(id, 'USD', 'en')}
            locale="en"
            checked={id === 'standard'}
            onSelect={onSelect}
          />
        ))}
      </>
    )
    const plus = screen.getByRole('radio', { name: '70 credits for $19.99, recommended' })
    expect(plus).not.toBeChecked()
    expect(plus).not.toHaveAccessibleDescription()
    fireEvent.click(plus)
    expect(onSelect).toHaveBeenCalledWith('plus')
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.queryByTestId(/^buy-pack-/)).toBeNull()
  })
})

describe('PackRow CSS', () => {
  it('Buy 알약 40px, 누름 영역은 위아래 2px 더(44px)', () => {
    expect(CSS).toMatch(/\.buy\s*\{[^}]*height:\s*40px/)
    expect(CSS).toMatch(/\.buy::after\s*\{[^}]*top:\s*-2px[^}]*bottom:\s*-2px/)
  })

  it('빨강(--seal) 없음, 토큰만', () => {
    expect(CSS).not.toMatch(/--seal|--fire/)
    expect(CSS).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })
})
