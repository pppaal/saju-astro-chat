/**
 * What stands on the screen before a counselor is ready, and what the tarot window says afterwards.
 */
import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { cardsAsAnswer } from '@/components/counselor/chat/cardsAsAnswer'
import { ChatStart } from '@/components/counselor/chat/ChatStart'
import { ChatWaiting, OpeningChat, WaitingChat } from '@/components/counselor/chat/ChatWaiting'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

describe('ChatWaiting', () => {
  it.each([
    ['destiny', 'Destiny Counselor'],
    ['compat', 'Compatibility Counselor'],
  ] as const)('the server sends words for %s, not an empty page', (kind, title) => {
    const html = renderToString(<ChatWaiting kind={kind} />)
    const page = document.createElement('div')
    page.innerHTML = html
    expect(page.querySelector('h1')?.textContent).toBe(title)
    expect(page.querySelector('h2')?.textContent).toBeTruthy()
    expect(page.textContent).toContain('3 credits per question.')
  })

  it('the box has its place, but nobody lands in it before it works', () => {
    render(<ChatWaiting kind="destiny" />)
    const box = screen.getByPlaceholderText('Ask your question')
    expect(box.closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Menu' }).closest('[inert]')).toBeNull()
  })

  it('an earlier chat opens with a quiet line, without the start in between', () => {
    render(<WaitingChat kind="destiny" locale="en" start={<OpeningChat locale="en" />} />)
    expect(screen.getByText('Opening your chat')).toBeInTheDocument()
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })

  it('the start the server sent stays until that chat is there, and says what it waits for', () => {
    const { rerender } = render(<ChatStart kind="destiny" locale="en" opening />)
    expect(screen.getByRole('heading')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Opening your chat')
    rerender(<ChatStart kind="destiny" locale="en" />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('cardsAsAnswer', () => {
  const read = {
    question: 'Will I move this year?',
    spreadTitle: 'Two Cards',
    cards: [
      { name: 'The Star', isReversed: false, position: 'Now' },
      { name: 'Six of Swords', isReversed: true, position: 'Next' },
    ],
    overallMessage: 'You are ready before the plan is.',
    guidance: 'Ask for the date first.',
  }

  it('is one readable answer in the language of the page', () => {
    expect(cardsAsAnswer(read, 'en')).toBe(
      [
        '🃏 **Tarot Reading** (Two Cards)',
        '**Question:** Will I move this year?',
        '**Cards:**\n• Now: The Star\n• Next: Six of Swords (reversed)',
        '**Reading:**\nYou are ready before the plan is.',
        '**Guidance:** Ask for the date first.',
      ].join('\n\n')
    )
    const korean = cardsAsAnswer({ ...read, affirmation: '괜찮아요' }, 'ko', '민지와 준호')
    expect(korean).toMatch(/^🃏 \*\*타로 리딩 결과 — 민지와 준호\*\* \(Two Cards\)/)
    expect(korean).toContain('Six of Swords (역방향)')
    expect(korean).toMatch(/\*\*확언:\*\* _괜찮아요_$/)
  })

  it('names only the card when the spread has no named places', () => {
    const cards = read.cards.map(({ name, isReversed }) => ({ name, isReversed }))
    expect(cardsAsAnswer({ ...read, cards }, 'en')).toContain(
      '**Cards:**\n• The Star\n• Six of Swords (reversed)\n'
    )
  })
})
