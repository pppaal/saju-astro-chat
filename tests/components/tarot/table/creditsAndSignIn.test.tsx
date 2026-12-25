// A visitor who has no credits left meets the same window as everywhere else on the site (it is the only
// place with the first-purchase pack), and both stops on the way to a reading are counted once each.
import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/components/auth/GoogleLoginPanel', () => ({ default: () => <p>google panel</p> }))
vi.mock('@/components/ui/CreditDepletedModal', () => ({
  default: (props: { type: string; requiredCredits?: number; remainingCredits?: number }) => (
    <div role="dialog">
      {props.type}, takes {props.requiredCredits}, has {String(props.remainingCredits)}
    </div>
  ),
}))

import { ToSignIn } from '@/components/tarot/table/ToSignIn'
import { GetCredits } from '@/components/tarot/table/GetCredits'
import { CreditModalProvider } from '@/contexts/CreditModalContext'

const sent: Record<string, string>[] = []
beforeEach(() => {
  sent.length = 0
  localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/track/event') sent.push(JSON.parse(String(init?.body)))
      return new Response('{}')
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('no credits left', () => {
  it('opens the credit window with what the reading takes, and counts the stop once', async () => {
    render(
      <StrictMode>
        <CreditModalProvider>
          <GetCredits lang="en" cost={2} />
        </CreditModalProvider>
      </StrictMode>
    )
    const stops = () => sent.filter(({ type }) => type === 'credits_depleted_shown')
    expect(stops()).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Get credits' }))
    expect((await screen.findByRole('dialog')).textContent).toBe('depleted, takes 2, has undefined')
    expect(stops()).toHaveLength(1)
    expect(localStorage.getItem('checkout_return_url')).toBe('/tarot')
  })
})

describe('sign-in at the table', () => {
  it('is counted once, as the tarot cards', async () => {
    render(
      <StrictMode>
        <ToSignIn lang="en" />
      </StrictMode>
    )
    expect(await screen.findByText('google panel')).toBeTruthy()
    expect(sent.map(({ type, context }) => [type, context])).toEqual([
      ['login_prompt_shown', 'tarot_cards'],
    ])
  })
})
