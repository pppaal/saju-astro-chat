/**
 * The first step for somebody who came by a link: the card backs. One card is "one card", three are "3 cards".
 */
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { CardLookProvider } from '@/components/tarot/cards/CardLook'
import DeckSelector from '@/app/tarot/[categoryName]/[spreadId]/components/DeckSelector'
import { CARD_COLORS } from '@/app/tarot/[categoryName]/[spreadId]/constants'
import { tarotThemes } from '@/lib/tarot/tarot-spreads-data'

function open(
  cardCount: number,
  over: Partial<React.ComponentProps<typeof DeckSelector>> = {},
  look: 'painted' | 'ink' = 'painted'
) {
  const spreadInfo = tarotThemes[0].spreads.find((spread) => spread.cardCount === cardCount)!
  render(
    <CardLookProvider look={look}>
      <DeckSelector
        spreadInfo={spreadInfo}
        selectedColor={CARD_COLORS[0]}
        userTopic=""
        language="en"
        isGuestUser={false}
        signInUrl="/auth/signin"
        onColorSelect={() => {}}
        onStartReading={() => {}}
        {...over}
      />
    </CardLookProvider>
  )
}

afterEach(cleanup)

describe('DeckSelector', () => {
  it('asks for no back with the ink deck, which has only one', () => {
    const onStartReading = vi.fn()
    open(3, { onStartReading }, 'ink')
    expect(screen.queryAllByRole('radio')).toEqual([])
    expect(screen.queryByText(/card backs/i)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Pick 3 cards' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Pick my cards' }))
    expect(onStartReading).toHaveBeenCalledTimes(1)
  })

  it('one card', () => {
    open(1)
    expect(screen.getByText('Then you pick one card yourself, face down.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pick my card' })).toBeInTheDocument()
  })

  it('three cards', () => {
    open(3)
    expect(screen.getByText('Then you pick 3 cards yourself, face down.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pick my cards' })).toBeInTheDocument()
  })

  it('Korean', () => {
    open(1, { language: 'ko' })
    expect(screen.getByRole('button', { name: '카드 고르기' })).toBeInTheDocument()
  })

  it('hands over the whole deck that was picked, and starts', () => {
    const onColorSelect = vi.fn()
    const onStartReading = vi.fn()
    open(3, { onColorSelect, onStartReading, userTopic: 'What should I focus on?' })
    expect(screen.getByText('What should I focus on?')).toBeInTheDocument()
    const backs = screen.getAllByRole('radio')
    expect(backs).toHaveLength(CARD_COLORS.length)
    expect(backs[0]).toBeChecked()
    fireEvent.click(backs[1])
    expect(onColorSelect).toHaveBeenCalledWith(CARD_COLORS[1])
    fireEvent.click(screen.getByTestId('tarot-start-reading'))
    expect(onStartReading).toHaveBeenCalledTimes(1)
  })

  it('a guest hears before the first card that the reading needs a sign-in; a member does not', () => {
    open(3, { isGuestUser: true, signInUrl: '/auth/signin?callbackUrl=%2Ftarot' })
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/auth/signin?callbackUrl=%2Ftarot'
    )
    cleanup()
    open(3)
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
  })
})
