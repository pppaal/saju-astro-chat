/**
 * 덱 고르기 화면 — 한 장이면 "1 card", 여러 장이면 "3 cards".
 */
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import DeckSelector from '@/app/tarot/[categoryName]/[spreadId]/components/DeckSelector'
import { CARD_COLORS } from '@/app/tarot/[categoryName]/[spreadId]/constants'
import { tarotThemes } from '@/lib/tarot/tarot-spreads-data'

vi.mock('@/components/ui/BackButton', () => ({ default: () => null }))
vi.mock('@/components/ui/CreditBadge', () => ({ default: () => null }))

function open(cardCount: number, language = 'en') {
  const spreadInfo = tarotThemes[0].spreads.find((spread) => spread.cardCount === cardCount)!
  render(
    <DeckSelector
      spreadInfo={spreadInfo}
      selectedColor={CARD_COLORS[0]}
      userTopic=""
      personalizationOptions={{ includeSaju: false, includeAstrology: false }}
      language={language}
      isGuestUser={false}
      signInUrl="/auth/signin"
      onColorSelect={() => {}}
      onStartReading={() => {}}
      onPersonalizationChange={() => {}}
    />
  )
}

afterEach(cleanup)

describe('DeckSelector', () => {
  it('한 장', () => {
    open(1)
    expect(screen.getByText('1 card')).toBeInTheDocument()
    expect(
      screen.getByText('Pick your deck style, then choose 1 card by intuition.')
    ).toBeInTheDocument()
  })

  it('여러 장', () => {
    open(3)
    expect(screen.getByText('3 cards')).toBeInTheDocument()
    expect(
      screen.getByText('Pick your deck style, then choose 3 cards by intuition.')
    ).toBeInTheDocument()
  })

  it('한국어', () => {
    open(1, 'ko')
    expect(screen.getByText('1장')).toBeInTheDocument()
  })
})
