/**
 * The help window: numbers that can be tapped, focus in and back, and the text that stays on a page
 * without a conversation.
 */
import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import CrisisModal from '@/components/destiny-map/modals/CrisisModal'
import type { HelpFirst } from '@/hooks/useHelpFirst'
import { crisisMessage } from '@/lib/safety/crisis'

const help = (over: Partial<HelpFirst> = {}): HelpFirst => ({
  lang: 'en',
  open: true,
  ask: async () => null,
  close: vi.fn(),
  focusToken: undefined,
  ...over,
})
const links = () =>
  screen.getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')] as const)

describe('CrisisModal', () => {
  it('every number is one link: 988 by call and by text message, 109 by call', () => {
    const { rerender } = render(<CrisisModal help={help()} />)
    const dialog = screen.getByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    // Said by a screen reader when the window opens.
    expect(dialog).toHaveAccessibleName()
    expect(dialog).toHaveAccessibleDescription()
    expect(links()).toEqual([
      ['Call 988 (US)', 'tel:988'],
      ['Text 988 (US)', 'sms:988'],
      ['Call 109 (Korea)', 'tel:109'],
      ['Call 116 123 (UK)', 'tel:116123'],
    ])

    rerender(<CrisisModal help={help({ lang: 'ko' })} />)
    expect(screen.getByRole('dialog').getAttribute('lang')).toBe('ko')
    expect(links().map(([, href]) => href)).toEqual([
      'tel:988',
      'sms:988',
      'tel:109',
      'tel:15770199',
    ])
  })

  it('focus goes to the first number and back; Escape is not heard by a window behind', async () => {
    const behind = vi.fn()
    document.addEventListener('keydown', behind)
    function Page() {
      const [open, setOpen] = React.useState(false)
      const close = React.useCallback(() => setOpen(false), [])
      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          <CrisisModal help={help({ open, close })} />
        </>
      )
    }
    render(<Page />)
    const opener = screen.getByRole('button', { name: 'open' })
    opener.focus()
    fireEvent.click(opener)
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('link')[0]))

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(opener)
    expect(behind).not.toHaveBeenCalled()
    document.removeEventListener('keydown', behind)
  })

  it('a window that opens by itself behind it does not get the focus', async () => {
    render(
      <>
        <CrisisModal help={help()} />
        <input aria-label="name" />
      </>
    )
    const first = screen.getAllByRole('link')[0]
    await waitFor(() => expect(document.activeElement).toBe(first))
    // The birthday window of a member whose sign-in is known late puts the focus into its first box.
    screen.getByRole('textbox', { hidden: true }).focus()
    expect(document.activeElement).toBe(first)
  })

  it('closed: the help text stays only where a page asks for it', () => {
    const { rerender, container } = render(<CrisisModal help={help({ open: false })} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<CrisisModal help={help({ open: false, lang: 'ko' })} note />)
    expect(screen.getByRole('status').textContent).toBe(crisisMessage('ko'))
    rerender(<CrisisModal help={help({ open: false, lang: null })} note />)
    expect(container).toBeEmptyDOMElement()
  })
})
