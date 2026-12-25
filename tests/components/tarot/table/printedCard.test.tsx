import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { InkFace } from '@/components/tarot/table/InkFace'
import { cardPicture } from '@/lib/tarot/cardPicture'
import { DRAWN } from '../../../fixtures/tarotTable'

// The drawing of a card is a file of its own. A bad line can lose it.
vi.mock('@/lib/tarot/inkDeck/load', () => ({ loadInkCard: async () => null }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))

it('a card whose drawing does not arrive is still a card of this deck', async () => {
  const onDrawn = vi.fn()
  render(<InkFace {...DRAWN[0]} lang="en" ink="draw" width={200} onDrawn={onDrawn} />)
  const card = screen.getByRole('img')
  await vi.waitFor(() => expect(card.querySelector('img')).not.toBeNull())
  const { card: drawn } = DRAWN[0]
  expect(card.querySelector('img')).toHaveAttribute(
    'src',
    cardPicture(drawn.id, 'large', 'ink')?.src
  )
  expect(onDrawn).toHaveBeenCalled()
})
