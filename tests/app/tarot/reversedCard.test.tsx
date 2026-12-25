/**
 * 결과 화면의 뒤집힌 카드 — 첫 줄에서도 그림은 거꾸로, "Reversed" 글자는 바로.
 */
import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { HorizontalCardsGrid } from '@/app/tarot/[categoryName]/[spreadId]/components/ResultsView/HorizontalCardsGrid'
import { DetailedCardItem } from '@/app/tarot/[categoryName]/[spreadId]/components/ResultsView/DetailedCardItem'
import { CARD_COLORS } from '@/app/tarot/[categoryName]/[spreadId]/constants'
import { tarotDeck } from '@/lib/tarot/data'
import type { ReadingResult } from '@/app/tarot/[categoryName]/[spreadId]/types'

const drawnCards = [
  { card: tarotDeck[0], isReversed: false },
  { card: tarotDeck[1], isReversed: true },
]

/** 자신이나 조상이 뒤집혀 있나. */
function isTurned(el: Element | null): boolean {
  return el!.closest('[class*="turned"]') !== null
}

describe('뒤집힌 카드', () => {
  it('첫 줄 — 뒤집힌 카드만 그림이 거꾸로, 글자는 바로', () => {
    render(
      <HorizontalCardsGrid
        readingResult={{ drawnCards } as unknown as ReadingResult}
        selectedColor={CARD_COLORS[0]}
        language="en"
        revealedCards={[0, 1]}
        onCardReveal={() => {}}
        canRevealCard={() => true}
        isCardRevealed={() => true}
      />
    )
    const [first, second] = screen.getAllByRole('listitem')
    expect(isTurned(first.querySelector('img'))).toBe(false)
    expect(within(first).queryByText('Reversed')).toBeNull()

    expect(isTurned(second.querySelector('img'))).toBe(true)
    expect(isTurned(within(second).getByText('Reversed'))).toBe(false)
  })

  it('아래 상세 — 그림은 거꾸로, 글자는 바로', () => {
    const { container } = render(
      <DetailedCardItem drawnCard={drawnCards[1]} index={1} positionTitle="Card 2" language="en" />
    )
    expect(isTurned(container.querySelector('img'))).toBe(true)
    const name = screen.getByRole('heading', { level: 3 })
    expect(name).toHaveTextContent('(Reversed)')
    expect(isTurned(name)).toBe(false)
  })

  it('아직 엎어진 카드 — 이름 대신 뒤집는 버튼, 차례가 아니면 버튼도 없다', () => {
    const onCardReveal = vi.fn()
    render(
      <HorizontalCardsGrid
        readingResult={{ drawnCards } as unknown as ReadingResult}
        selectedColor={CARD_COLORS[0]}
        language="en"
        revealedCards={[]}
        onCardReveal={onCardReveal}
        canRevealCard={(index) => index === 0}
        isCardRevealed={() => false}
      />
    )
    expect(document.body.textContent).not.toContain(tarotDeck[0].name)
    fireEvent.click(screen.getByRole('button', { name: 'Turn it over' }))
    expect(onCardReveal).toHaveBeenCalledWith(0)
    const [, second] = screen.getAllByRole('listitem')
    expect(within(second).queryByRole('button')).toBeNull()
  })
})
