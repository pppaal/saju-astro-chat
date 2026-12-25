/**
 * 결과 화면의 뒤집힌 카드 — 첫 줄에서도 그림은 거꾸로, "Reversed" 글자는 바로.
 */
import React from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { HorizontalCardsGrid } from '@/app/tarot/[categoryName]/[spreadId]/components/ResultsView/HorizontalCardsGrid'
import { DetailedCardItem } from '@/app/tarot/[categoryName]/[spreadId]/components/ResultsView/DetailedCardItem'
import { CARD_COLORS } from '@/app/tarot/[categoryName]/[spreadId]/constants'
import { tarotDeck } from '@/lib/tarot/data'
import type { ReadingResult } from '@/app/tarot/[categoryName]/[spreadId]/types'

const drawnCards = [
  { card: tarotDeck[0], isReversed: false },
  { card: tarotDeck[1], isReversed: true },
]
const translate = (_key: string, fallback: string) => fallback

/** 자신이나 container 안의 조상이 뒤집혀 있나. */
function isTurned(el: HTMLElement): boolean {
  return el.closest('.rotate-180') !== null
}

describe('뒤집힌 카드', () => {
  it('첫 줄 — 뒤집힌 카드만 그림이 거꾸로, 글자는 바로', () => {
    render(
      <HorizontalCardsGrid
        readingResult={{ drawnCards } as unknown as ReadingResult}
        selectedColor={CARD_COLORS[0]}
        selectedDeckStyle="celestial"
        language="en"
        revealedCards={[0, 1]}
        onCardReveal={() => {}}
        canRevealCard={() => true}
        isCardRevealed={() => true}
        translate={translate}
      />
    )
    const [first, second] = screen.getAllByRole('button')
    expect(isTurned(within(first).getByRole('img'))).toBe(false)
    expect(within(first).queryByText('Reversed')).toBeNull()

    expect(isTurned(within(second).getByRole('img'))).toBe(true)
    expect(isTurned(within(second).getByText('Reversed'))).toBe(false)
  })

  it('아래 상세 — 그림은 거꾸로, 글자는 바로', () => {
    render(
      <DetailedCardItem
        drawnCard={drawnCards[1]}
        index={1}
        positionTitle="Card 2"
        language="en"
        selectedDeckStyle="celestial"
        translate={translate}
      />
    )
    expect(isTurned(screen.getByRole('img'))).toBe(true)
    expect(isTurned(screen.getByText('Reversed'))).toBe(false)
    // 이름과 (Reversed) 는 긴 카드에서도 잘리지 않는다.
    expect(screen.getByRole('heading')).toHaveTextContent('(Reversed)')
    expect(screen.getByRole('heading')).not.toHaveClass('truncate')
  })
})
