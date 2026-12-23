// One tarot card on a page, lying still or set in motion by the visitor.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CardFace } from '@/components/tarot/cards/CardFace'
import { MovingCard } from '@/components/tarot/cards/MovingCard'

const DEATH = 13
const STILL = '/images/tarot/posters/13-death.webp'
const MOVING = '/images/tarot/13-death.webp'

describe('CardFace', () => {
  it('shows the card with its size, so nothing jumps when it arrives', () => {
    render(<CardFace cardId={DEATH} alt="Death tarot card" size="large" first />)
    const card = screen.getByRole('img', { name: 'Death tarot card' })
    expect(card).toHaveAttribute('src', STILL)
    expect(card).toHaveAttribute('width', '280')
    expect(card).toHaveAttribute('height', '420')
    expect(card).toHaveAttribute('loading', 'eager')
  })

  it('waits until it comes near, unless it is the first thing on the page', () => {
    render(<CardFace cardId={DEATH} alt="Death" />)
    expect(screen.getByRole('img')).toHaveAttribute('loading', 'lazy')
  })

  it('lies upside down when it was drawn that way', () => {
    const { rerender } = render(<CardFace cardId={DEATH} alt="Death" reversed />)
    expect(screen.getByRole('img').className).toMatch(/turned/)
    rerender(<CardFace cardId={DEATH} alt="Death" />)
    expect(screen.getByRole('img').className).not.toMatch(/turned/)
  })

  it('shows an empty sheet for a card it does not know, never another card', () => {
    const { container, rerender } = render(<CardFace cardId={-1} alt="The Lost Card" />)
    expect(screen.getByRole('img', { name: 'The Lost Card' }).tagName).toBe('SPAN')
    rerender(<CardFace cardId={-1} alt="" />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('MovingCard', () => {
  const words = { play: 'See it move', wait: 'One moment', stop: 'Hold it still' }
  const setUp = () => {
    const { container } = render(
      <MovingCard moving={MOVING} words={words}>
        <CardFace cardId={DEATH} alt="Death tarot card" />
      </MovingCard>
    )
    const moving = () => container.querySelector(`img[src="${MOVING}"]`)
    return { moving, press: (label: string) => fireEvent.click(screen.getByText(label)) }
  }

  it('asks for the large picture only when somebody wants it, and keeps the still one until then', () => {
    const { moving, press } = setUp()
    expect(moving()).toBeNull()
    press('See it move')
    expect(moving()?.className).toMatch(/waiting/)
    expect(screen.getByRole('img', { name: 'Death tarot card' })).toHaveAttribute('src', STILL)
    expect(screen.getByRole('button', { name: 'One moment' })).toBeEnabled()
    fireEvent.load(moving() as Element)
    expect(moving()?.className).not.toMatch(/waiting/)
  })

  it('stops when asked, also while it is still loading', () => {
    const { moving, press } = setUp()
    press('See it move')
    press('One moment')
    expect(moving()).toBeNull()
    press('See it move')
    fireEvent.load(moving() as Element)
    press('Hold it still')
    expect(moving()).toBeNull()
    expect(screen.getByRole('button', { name: 'See it move' })).toBeVisible()
  })

  it('goes back to the still card when the large picture does not arrive', () => {
    const { moving, press } = setUp()
    press('See it move')
    fireEvent.error(moving() as Element)
    expect(moving()).toBeNull()
    expect(screen.getByRole('button', { name: 'See it move' })).toBeVisible()
  })

  it('is not offered to people who asked for less motion', () => {
    const css = readFileSync(
      resolve(__dirname, '../../../src/components/tarot/cards/CardFace.module.css'),
      'utf8'
    )
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.ask \{\s*display: none;\s*\}\s*\}/
    )
  })
})
